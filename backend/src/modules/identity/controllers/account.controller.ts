import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  AccountService,
  type AdminUserSummary,
} from "../services/account.service.js";
import { UpdateStatusDto, UpdateRoleDto, GrantCapabilityDto } from "../dto/index.js";
import { CurrentUser, Roles } from "../decorators/index.js";
import { SessionAuthGuard } from "../guards/session-auth.guard.js";
import { RolesGuard } from "../guards/roles.guard.js";
import type { SafeUser } from "../services/auth.service.js";

@Controller("admin/users")
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles("admin")
export class AccountController {
  constructor(private readonly accountService: AccountService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async listUsers(
    @Query("role") role?: string,
    @Query("status") status?: string,
    @Query("search") search?: string,
    @Query("limit") limit?: string,
  ): Promise<AdminUserSummary[]> {
    return await this.accountService.listUsers({
      role: role as "customer" | "media_team" | "admin" | undefined,
      status: status as
        | "active"
        | "pending_verification"
        | "suspended"
        | "deactivated"
        | undefined,
      search,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get(":id")
  async getUser(
    @Param("id") id: string,
  ): Promise<{ user: SafeUser; capabilities: string[] }> {
    const user = await this.accountService.getSafeUserById(id);
    if (!user) {
      throw new NotFoundException("User not found");
    }
    const capabilities = await this.accountService.getUserCapabilities(id);
    return { user, capabilities };
  }

  @Patch(":id/status")
  @HttpCode(HttpStatus.OK)
  async updateStatus(
    @Param("id") id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentUser() admin: SafeUser,
  ): Promise<{ user: SafeUser }> {
    const user = await this.accountService.updateAccountStatus(
      admin.id,
      id,
      dto.status,
    );
    return { user };
  }

  @Patch(":id/role")
  @HttpCode(HttpStatus.OK)
  async updateRole(
    @Param("id") id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser() admin: SafeUser,
  ): Promise<{ user: SafeUser }> {
    const user = await this.accountService.updateUserRole(
      admin.id,
      id,
      dto.role,
    );
    return { user };
  }

  @Post(":id/capabilities")
  @HttpCode(HttpStatus.CREATED)
  async grantCapability(
    @Param("id") id: string,
    @Body() dto: GrantCapabilityDto,
    @CurrentUser() admin: SafeUser,
  ): Promise<{ message: string }> {
    await this.accountService.grantCapability(admin.id, id, dto.capability);
    return { message: `Capability '${dto.capability}' granted successfully` };
  }

  @Delete(":id/capabilities/:capability")
  @HttpCode(HttpStatus.OK)
  async revokeCapability(
    @Param("id") id: string,
    @Param("capability") capability: string,
    @CurrentUser() admin: SafeUser,
  ): Promise<{ message: string }> {
    await this.accountService.revokeCapability(admin.id, id, capability);
    return { message: `Capability '${capability}' revoked successfully` };
  }

  @Delete(":id/devices/:deviceId")
  @HttpCode(HttpStatus.OK)
  async revokeUserDevice(
    @Param("id", new ParseUUIDPipe({ version: "4" })) id: string,
    @Param("deviceId", new ParseUUIDPipe({ version: "4" })) deviceId: string,
    @CurrentUser() admin: SafeUser,
  ): Promise<{ message: string }> {
    await this.accountService.revokeUserDevice(admin.id, id, deviceId);
    return { message: "User device revoked successfully" };
  }
}
