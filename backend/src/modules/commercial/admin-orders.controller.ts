import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from "@nestjs/common";
import { Roles } from "../identity/decorators/index.js";
import { SessionAuthGuard } from "../identity/guards/session-auth.guard.js";
import { RolesGuard } from "../identity/guards/roles.guard.js";
import {
  AdminAnalyticsService,
  type AdminAnalyticsSummary,
  type AdminOrderView,
} from "./admin-analytics.service.js";

@Controller("admin")
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles("admin")
export class AdminOrdersController {
  constructor(private readonly analyticsService: AdminAnalyticsService) {}

  @Get("orders")
  @HttpCode(HttpStatus.OK)
  async listOrders(
    @Query("status") status?: string,
    @Query("targetKind") targetKind?: string,
    @Query("customerId", new ParseUUIDPipe({ version: "4", optional: true }))
    customerId?: string,
    @Query("limit") limit?: string,
  ): Promise<AdminOrderView[]> {
    return await this.analyticsService.listAdminOrders({
      status: status as
        | "PENDING_PAYMENT"
        | "PAID"
        | "EXPIRED"
        | "CANCELLED"
        | undefined,
      targetKind: targetKind as
        | "MOVIE"
        | "SERIES"
        | "SEASON"
        | "EPISODE"
        | "CATALOG"
        | undefined,
      customerId,
      limit: limit ? parseInt(limit, 10) : undefined,
    });
  }

  @Get("analytics/summary")
  @HttpCode(HttpStatus.OK)
  async getAnalyticsSummary(): Promise<AdminAnalyticsSummary> {
    return await this.analyticsService.getAnalyticsSummary();
  }
}
