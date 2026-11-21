import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { SessionAuthGuard } from "../../identity/guards/session-auth.guard.js";
import { RolesGuard } from "../../identity/guards/roles.guard.js";
import { CapabilitiesGuard } from "../../identity/guards/capabilities.guard.js";
import { Roles, CurrentUser } from "../../identity/decorators/index.js";
import { TaxonomyService } from "../services/taxonomy.service.js";
import {
  CreateCategoryDto,
  UpdateCategoryDto,
  CreateCountryDto,
  UpdateCountryDto,
  CreateDjDto,
  UpdateDjDto,
} from "../dto/taxonomy.dto.js";
import type { CategoryRecord } from "../../../infrastructure/database/schemas/categories.schema.js";
import type { CountryRecord } from "../../../infrastructure/database/schemas/countries.schema.js";
import type { DjVoiceArtistRecord } from "../../../infrastructure/database/schemas/dj-voice-artists.schema.js";

/**
 * Canonical Taxonomy Controller (ARCH-03).
 * Read access (GET) is permitted for media_team and admin.
 * All canonical taxonomy write operations (POST / PATCH / DELETE) are strictly Admin-only.
 */
@Controller("staff/taxonomies")
@UseGuards(SessionAuthGuard, RolesGuard, CapabilitiesGuard)
@Roles("admin")
export class TaxonomyController {
  constructor(private readonly taxonomy: TaxonomyService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  @Roles("media_team", "admin")
  async listAllTaxonomies(): Promise<{
    categories: CategoryRecord[];
    countries: CountryRecord[];
    voiceArtists: DjVoiceArtistRecord[];
  }> {
    return await this.taxonomy.listAllTaxonomies();
  }

  // =========================================================================
  // CATEGORIES (ADMIN-ONLY WRITES)
  // =========================================================================

  @Post("categories")
  @HttpCode(HttpStatus.CREATED)
  @Roles("admin")
  async createCategory(
    @Body() dto: CreateCategoryDto,
    @CurrentUser("id") actorId: string,
  ): Promise<CategoryRecord> {
    return await this.taxonomy.createCategory(dto, actorId);
  }

  @Patch("categories/:id")
  @HttpCode(HttpStatus.OK)
  @Roles("admin")
  async updateCategory(
    @Param("id") id: string,
    @Body() dto: UpdateCategoryDto,
    @CurrentUser("id") actorId: string,
  ): Promise<CategoryRecord> {
    return await this.taxonomy.updateCategory(id, dto, actorId);
  }

  @Post("categories/:id/deactivate")
  @HttpCode(HttpStatus.OK)
  @Roles("admin")
  async deactivateCategory(
    @Param("id") id: string,
    @CurrentUser("id") actorId: string,
  ): Promise<CategoryRecord> {
    return await this.taxonomy.deactivateCategory(id, actorId);
  }

  @Delete("categories/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles("admin")
  async deleteCategory(
    @Param("id") id: string,
    @CurrentUser("id") actorId: string,
  ): Promise<void> {
    await this.taxonomy.deleteCategory(id, actorId);
  }

  // =========================================================================
  // COUNTRIES (ADMIN-ONLY WRITES)
  // =========================================================================

  @Post("countries")
  @HttpCode(HttpStatus.CREATED)
  @Roles("admin")
  async createCountry(
    @Body() dto: CreateCountryDto,
    @CurrentUser("id") actorId: string,
  ): Promise<CountryRecord> {
    return await this.taxonomy.createCountry(dto, actorId);
  }

  @Patch("countries/:id")
  @HttpCode(HttpStatus.OK)
  @Roles("admin")
  async updateCountry(
    @Param("id") id: string,
    @Body() dto: UpdateCountryDto,
    @CurrentUser("id") actorId: string,
  ): Promise<CountryRecord> {
    return await this.taxonomy.updateCountry(id, dto, actorId);
  }

  @Post("countries/:id/deactivate")
  @HttpCode(HttpStatus.OK)
  @Roles("admin")
  async deactivateCountry(
    @Param("id") id: string,
    @CurrentUser("id") actorId: string,
  ): Promise<CountryRecord> {
    return await this.taxonomy.deactivateCountry(id, actorId);
  }

  @Delete("countries/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles("admin")
  async deleteCountry(
    @Param("id") id: string,
    @CurrentUser("id") actorId: string,
  ): Promise<void> {
    await this.taxonomy.deleteCountry(id, actorId);
  }

  // =========================================================================
  // DJ / VOICE ARTISTS (ADMIN-ONLY WRITES)
  // =========================================================================

  @Post("djs")
  @HttpCode(HttpStatus.CREATED)
  @Roles("admin")
  async createDj(
    @Body() dto: CreateDjDto,
    @CurrentUser("id") actorId: string,
  ): Promise<DjVoiceArtistRecord> {
    return await this.taxonomy.createDj(dto, actorId);
  }

  @Patch("djs/:id")
  @HttpCode(HttpStatus.OK)
  @Roles("admin")
  async updateDj(
    @Param("id") id: string,
    @Body() dto: UpdateDjDto,
    @CurrentUser("id") actorId: string,
  ): Promise<DjVoiceArtistRecord> {
    return await this.taxonomy.updateDj(id, dto, actorId);
  }

  @Post("djs/:id/deactivate")
  @HttpCode(HttpStatus.OK)
  @Roles("admin")
  async deactivateDj(
    @Param("id") id: string,
    @CurrentUser("id") actorId: string,
  ): Promise<DjVoiceArtistRecord> {
    return await this.taxonomy.deactivateDj(id, actorId);
  }

  @Delete("djs/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles("admin")
  async deleteDj(
    @Param("id") id: string,
    @CurrentUser("id") actorId: string,
  ): Promise<void> {
    await this.taxonomy.deleteDj(id, actorId);
  }
}
