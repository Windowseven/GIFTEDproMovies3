import {
  BadRequestException,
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
import { CommercialService } from "./commercial.service.js";
import type {
  CustomerOfferQueryFilters,
  CustomerOfferView,
} from "./commercial.repository.js";

const VALID_TARGET_KINDS = new Set([
  "MOVIE",
  "SERIES",
  "SEASON",
  "EPISODE",
  "CATALOG",
]);

@Controller("commercial/offers")
@UseGuards(SessionAuthGuard, RolesGuard)
@Roles("customer", "admin")
export class CustomerOffersController {
  constructor(private readonly commercialService: CommercialService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  async listActiveOffers(
    @Query("targetKind") targetKind?: string,
    @Query("contentId", new ParseUUIDPipe({ version: "4", optional: true }))
    contentId?: string,
    @Query("seasonId", new ParseUUIDPipe({ version: "4", optional: true }))
    seasonId?: string,
    @Query("episodeId", new ParseUUIDPipe({ version: "4", optional: true }))
    episodeId?: string,
  ): Promise<CustomerOfferView[]> {
    const filters: CustomerOfferQueryFilters = {};

    if (targetKind !== undefined && targetKind.trim().length > 0) {
      const normalized = targetKind.trim().toUpperCase();
      if (!VALID_TARGET_KINDS.has(normalized)) {
        throw new BadRequestException(
          "targetKind must be one of MOVIE, SERIES, SEASON, EPISODE, or CATALOG.",
        );
      }
      filters.targetKind = normalized as CustomerOfferQueryFilters["targetKind"];
    }

    if (contentId) {
      filters.contentId = contentId;
    }
    if (seasonId) {
      filters.seasonId = seasonId;
    }
    if (episodeId) {
      filters.episodeId = episodeId;
    }

    return await this.commercialService.listActiveCustomerOffers(filters);
  }
}
