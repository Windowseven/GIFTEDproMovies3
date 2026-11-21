import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { and, eq, sql } from "drizzle-orm";
import { DRIZZLE_DATABASE } from "../../../infrastructure/database/database.tokens.js";
import type { ApplicationDatabase } from "../../../infrastructure/database/database.module.js";
import { usersTable, type UserRecord } from "../../../infrastructure/database/schemas/users.schema.js";
import { userCapabilitiesTable } from "../../../infrastructure/database/schemas/capabilities.schema.js";
import { devicesTable } from "../../../infrastructure/database/schemas/devices.schema.js";
import { sessionsTable } from "../../../infrastructure/database/schemas/sessions.schema.js";
import { SessionService } from "./session.service.js";
import { AuditService } from "../../audit/audit.service.js";
import { sanitizeUser, type SafeUser } from "./auth.service.js";

export const VALID_CAPABILITIES = [
  "CONTENT_CREATE",
  "CONTENT_EDIT",
  "CONTENT_UPLOAD",
  "CONTENT_PUBLISH",
  "CONTENT_UNPUBLISH",
  "CONTENT_ARCHIVE",
  "CONTENT_DELETE",
  "TAXONOMY_MANAGE",
  "MEDIA_PREVIEW",
] as const;

export type StaffCapability = (typeof VALID_CAPABILITIES)[number];

export interface AdminUserListQuery {
  role?: "customer" | "media_team" | "admin";
  status?: "active" | "pending_verification" | "suspended" | "deactivated";
  search?: string;
  limit?: number;
}

export interface AdminUserSummary {
  id: string;
  email: string;
  role: string;
  status: string;
  emailVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  capabilities: string[];
  devices: {
    id: string;
    deviceName: string;
    deviceType: string;
    lastUsedAt: string;
  }[];
  ordersCount: number;
  paidOrdersCount: number;
  totalSpentTzs: number;
  hasActiveCatalogPass: boolean;
}

const VALID_ROLES = new Set(["customer", "media_team", "admin"]);
const VALID_STATUSES = new Set([
  "active",
  "pending_verification",
  "suspended",
  "deactivated",
]);

@Injectable()
export class AccountService {
  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: ApplicationDatabase,
    private readonly sessionService: SessionService,
    private readonly audit: AuditService,
  ) {}

  async getUserById(userId: string): Promise<UserRecord | null> {
    const [user] = await this.db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);

    return user ?? null;
  }

  async getSafeUserById(userId: string): Promise<SafeUser | null> {
    const user = await this.getUserById(userId);
    return user ? sanitizeUser(user) : null;
  }

  /**
   * Updates an account's status according to the approved state transition matrix.
   * Admin-only. Revokes all active sessions upon suspension or deactivation.
   * Fails closed on audit failure.
   */
  async updateAccountStatus(
    adminId: string,
    targetUserId: string,
    newStatus: "active" | "suspended" | "deactivated",
  ): Promise<SafeUser> {
    const user = await this.getUserById(targetUserId);
    if (!user) {
      throw new NotFoundException("Target user not found");
    }

    const currentStatus = user.status;

    // Validate Transition Matrix
    if (currentStatus === "deactivated") {
      throw new BadRequestException("Deactivated accounts cannot be modified or reactivated");
    }

    if (currentStatus === "pending_verification" && newStatus === "suspended") {
      throw new BadRequestException("Pending verification accounts cannot be transitioned directly to suspended");
    }

    if (currentStatus === newStatus) {
      return sanitizeUser(user);
    }

    const now = new Date();

    // 1. Update user status
    const [updated] = await this.db
      .update(usersTable)
      .set({
        status: newStatus,
        updatedAt: now,
      })
      .where(eq(usersTable.id, targetUserId))
      .returning();

    // 2. If suspended or deactivated, revoke all active sessions immediately
    if (newStatus === "suspended" || newStatus === "deactivated") {
      await this.sessionService.revokeAllUserSessions(targetUserId, `account_${newStatus}`);
    }

    // 3. Fail-closed audit
    await this.audit.recordEvent({
      actorId: adminId,
      action: "account.status_changed",
      resourceType: "user",
      resourceId: targetUserId,
      metadata: { from: currentStatus, to: newStatus },
      failClosed: true,
    });

    return sanitizeUser(updated!);
  }

  /**
   * Updates a user's role. Admin-only.
   * If demoting from staff to customer, strips capabilities and revokes active sessions.
   * Fails closed on audit.
   */
  async updateUserRole(
    adminId: string,
    targetUserId: string,
    newRole: "customer" | "media_team" | "admin",
  ): Promise<SafeUser> {
    const user = await this.getUserById(targetUserId);
    if (!user) {
      throw new NotFoundException("Target user not found");
    }

    const oldRole = user.role;
    if (oldRole === newRole) {
      return sanitizeUser(user);
    }

    const now = new Date();

    // 1. Update role
    const [updated] = await this.db
      .update(usersTable)
      .set({
        role: newRole,
        updatedAt: now,
      })
      .where(eq(usersTable.id, targetUserId))
      .returning();

    // 2. If demoting to customer, remove any staff capabilities
    if (newRole === "customer") {
      await this.db
        .delete(userCapabilitiesTable)
        .where(eq(userCapabilitiesTable.userId, targetUserId));
    }

    // 3. Mandatory: Revoke all active sessions on role change
    await this.sessionService.revokeAllUserSessions(targetUserId, "role_changed");

    // 4. Fail-closed audit
    await this.audit.recordEvent({
      actorId: adminId,
      action: "account.role_changed",
      resourceType: "user",
      resourceId: targetUserId,
      metadata: { from: oldRole, to: newRole },
      failClosed: true,
    });

    return sanitizeUser(updated!);
  }

  /**
   * Grants a capability to a staff member. Admin-only.
   * Invariant: Customers CANNOT receive staff capabilities!
   */
  async grantCapability(
    adminId: string,
    targetUserId: string,
    capability: string,
  ): Promise<void> {
    if (!VALID_CAPABILITIES.includes(capability as StaffCapability)) {
      throw new BadRequestException(`Invalid capability: ${capability}`);
    }

    const user = await this.getUserById(targetUserId);
    if (!user) {
      throw new NotFoundException("Target user not found");
    }

    if (user.role !== "media_team") {
      throw new ForbiddenException("Capabilities can only be granted to media_team staff");
    }

    const existing = await this.db
      .select()
      .from(userCapabilitiesTable)
      .where(
        and(
          eq(userCapabilitiesTable.userId, targetUserId),
          eq(userCapabilitiesTable.capability, capability),
        ),
      )
      .limit(1);

    if (existing[0]) {
      return;
    }

    await this.db.insert(userCapabilitiesTable).values({
      userId: targetUserId,
      capability,
      grantedBy: adminId,
    });

    // Invalidate sessions to refresh capabilities
    await this.sessionService.revokeAllUserSessions(targetUserId, "capability_granted");

    await this.audit.recordEvent({
      actorId: adminId,
      action: "staff.capability_granted",
      resourceType: "user_capability",
      resourceId: targetUserId,
      metadata: { capability },
      failClosed: true,
    });
  }

  /**
   * Revokes a capability from a staff member. Admin-only.
   */
  async revokeCapability(
    adminId: string,
    targetUserId: string,
    capability: string,
  ): Promise<void> {
    const existing = await this.db
      .select()
      .from(userCapabilitiesTable)
      .where(
        and(
          eq(userCapabilitiesTable.userId, targetUserId),
          eq(userCapabilitiesTable.capability, capability),
        ),
      )
      .limit(1);

    if (!existing[0]) {
      return;
    }

    await this.db
      .delete(userCapabilitiesTable)
      .where(
        and(
          eq(userCapabilitiesTable.userId, targetUserId),
          eq(userCapabilitiesTable.capability, capability),
        ),
      );

    await this.sessionService.revokeAllUserSessions(targetUserId, "capability_revoked");

    await this.audit.recordEvent({
      actorId: adminId,
      action: "staff.capability_revoked",
      resourceType: "user_capability",
      resourceId: targetUserId,
      metadata: { capability },
      failClosed: true,
    });
  }

  /**
   * Lists all active capabilities for a user.
   */
  async getUserCapabilities(userId: string): Promise<string[]> {
    const records = await this.db
      .select({ capability: userCapabilitiesTable.capability })
      .from(userCapabilitiesTable)
      .where(eq(userCapabilitiesTable.userId, userId));

    return records.map((r) => r.capability);
  }

  /**
   * Admin-only paginated list of sanitized users enriched with live capabilities,
   * devices, commercial spend aggregates, and active catalog pass status.
   */
  async listUsers(query: AdminUserListQuery = {}): Promise<AdminUserSummary[]> {
    const conditions = [sql`TRUE`];

    if (query.role) {
      if (!VALID_ROLES.has(query.role)) {
        throw new BadRequestException("role must be customer, media_team, or admin.");
      }
      conditions.push(sql`u.role = ${query.role}`);
    }

    if (query.status) {
      if (!VALID_STATUSES.has(query.status)) {
        throw new BadRequestException(
          "status must be active, pending_verification, suspended, or deactivated.",
        );
      }
      conditions.push(sql`u.status = ${query.status}`);
    }

    if (query.search && query.search.trim().length > 0) {
      const pattern = `%${query.search.trim()}%`;
      conditions.push(sql`u.email ILIKE ${pattern}`);
    }

    const limit = Math.min(Math.max(Number(query.limit ?? 100) || 100, 1), 200);
    const whereClause = sql.join(conditions, sql` AND `);

    const usersRes = await this.db.execute<{
      id: string;
      email: string;
      role: string;
      status: string;
      email_verified_at: Date | string | null;
      created_at: Date | string;
      updated_at: Date | string;
    }>(sql`
      SELECT u.id, u.email, u.role, u.status, u.email_verified_at, u.created_at, u.updated_at
      FROM users u
      WHERE ${whereClause}
      ORDER BY u.created_at DESC, u.id DESC
      LIMIT ${limit}
    `);

    const userRows = usersRes.rows ?? [];
    if (userRows.length === 0) {
      return [];
    }

    const userIdParams = sql.join(
      userRows.map((u) => sql`${u.id}::uuid`),
      sql`, `,
    );

    const [capsRes, devicesRes, orderStatsRes, activeVipRes] = await Promise.all([
      this.db.execute<{ user_id: string; capability: string }>(sql`
        SELECT user_id, capability
        FROM user_capabilities
        WHERE user_id IN (${userIdParams})
      `),
      this.db.execute<{
        id: string;
        user_id: string;
        device_name: string;
        device_type: string;
        last_used_at: Date | string;
      }>(sql`
        SELECT id, user_id, device_name, device_type, last_used_at
        FROM devices
        WHERE user_id IN (${userIdParams})
        ORDER BY last_used_at DESC
      `),
      this.db.execute<{
        customer_id: string;
        orders_count: number;
        paid_orders_count: number;
        total_spent_tzs: number;
      }>(sql`
        SELECT
          customer_id,
          COUNT(*)::int AS orders_count,
          COUNT(*) FILTER (WHERE status = 'PAID')::int AS paid_orders_count,
          COALESCE(SUM(amount_tzs) FILTER (WHERE status = 'PAID'), 0)::int AS total_spent_tzs
        FROM orders
        WHERE customer_id IN (${userIdParams})
        GROUP BY customer_id
      `),
      this.db.execute<{ customer_id: string }>(sql`
        SELECT DISTINCT e.customer_id
        FROM catalog_grants cg
        INNER JOIN entitlements e ON e.id = cg.entitlement_id
        WHERE e.customer_id IN (${userIdParams})
          AND e.status = 'ACTIVE'
          AND cg.valid_from <= transaction_timestamp()
          AND cg.valid_until > transaction_timestamp()
          AND NOT EXISTS (
            SELECT 1 FROM catalog_grant_revocations cgr
            WHERE cgr.order_id = cg.order_id
          )
      `),
    ]);

    const capsByUser = new Map<string, string[]>();
    for (const c of capsRes.rows ?? []) {
      const list = capsByUser.get(c.user_id) ?? [];
      list.push(c.capability);
      capsByUser.set(c.user_id, list);
    }

    const devicesByUser = new Map<
      string,
      { id: string; deviceName: string; deviceType: string; lastUsedAt: string }[]
    >();
    for (const d of devicesRes.rows ?? []) {
      const list = devicesByUser.get(d.user_id) ?? [];
      list.push({
        id: d.id,
        deviceName: d.device_name,
        deviceType: d.device_type,
        lastUsedAt: new Date(d.last_used_at).toISOString(),
      });
      devicesByUser.set(d.user_id, list);
    }

    const orderStatsByUser = new Map(
      (orderStatsRes.rows ?? []).map((o) => [o.customer_id, o]),
    );
    const vipUsers = new Set((activeVipRes.rows ?? []).map((r) => r.customer_id));

    return userRows.map((u) => {
      const stats = orderStatsByUser.get(u.id);
      return {
        id: u.id,
        email: u.email,
        role: u.role,
        status: u.status,
        emailVerifiedAt: u.email_verified_at
          ? new Date(u.email_verified_at).toISOString()
          : null,
        createdAt: new Date(u.created_at).toISOString(),
        updatedAt: new Date(u.updated_at).toISOString(),
        capabilities: capsByUser.get(u.id) ?? [],
        devices: devicesByUser.get(u.id) ?? [],
        ordersCount: Number(stats?.orders_count ?? 0),
        paidOrdersCount: Number(stats?.paid_orders_count ?? 0),
        totalSpentTzs: Number(stats?.total_spent_tzs ?? 0),
        hasActiveCatalogPass: vipUsers.has(u.id),
      };
    });
  }

  /**
   * Admin-only device revocation: revokes sessions tied to the device, removes the device,
   * and records a fail-closed audit event.
   */
  async revokeUserDevice(
    adminId: string,
    targetUserId: string,
    deviceId: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [device] = await tx
        .select()
        .from(devicesTable)
        .where(
          and(
            eq(devicesTable.id, deviceId),
            eq(devicesTable.userId, targetUserId),
          ),
        )
        .limit(1);

      if (!device) {
        throw new NotFoundException("Device not found for user");
      }

      const now = new Date();
      await tx
        .update(sessionsTable)
        .set({
          revokedAt: now,
          revokedReason: "admin_device_revoked",
        })
        .where(
          and(
            eq(sessionsTable.userId, targetUserId),
            eq(sessionsTable.deviceId, deviceId),
          ),
        );

      await tx
        .delete(devicesTable)
        .where(
          and(
            eq(devicesTable.id, deviceId),
            eq(devicesTable.userId, targetUserId),
          ),
        );

      await this.audit.recordEvent({
        tx,
        actorId: adminId,
        action: "admin.device_revoked",
        resourceType: "device",
        resourceId: deviceId,
        metadata: {
          targetUserId,
          deviceName: device.deviceName,
          deviceType: device.deviceType,
        },
        failClosed: true,
      });
    });
  }
}
