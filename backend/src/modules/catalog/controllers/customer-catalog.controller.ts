import {
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Query,
  UseGuards,
} from "@nestjs/common";
import { Public } from "../../identity/decorators/index.js";
import { SessionAuthGuard } from "../../identity/guards/session-auth.guard.js";
import {
  CustomerCatalogService,
  type CustomerMovieDetail,
  type CustomerSeriesDetail,
  type CustomerTitleCard,
  type PaginatedResult,
  type PublicTaxonomiesResponse,
} from "../services/customer-catalog.service.js";
import {
  GetCatalogTitlesQueryDto,
  SearchCatalogQueryDto,
} from "../dto/customer-catalog.dto.js";

@Controller("catalog")
@Public()
@UseGuards(SessionAuthGuard)
export class CustomerCatalogController {
  constructor(
    private readonly customerCatalogService: CustomerCatalogService,
  ) {}

  @Get("titles")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "public, max-age=30, stale-while-revalidate=120")
  async listTitles(
    @Query() query: GetCatalogTitlesQueryDto,
  ): Promise<PaginatedResult<CustomerTitleCard>> {
    return await this.customerCatalogService.listTitles(query);
  }

  @Get("titles/:slug")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "public, max-age=30, stale-while-revalidate=120")
  async getTitleBySlug(
    @Param("slug") slug: string,
  ): Promise<CustomerMovieDetail | CustomerSeriesDetail> {
    return await this.customerCatalogService.getTitleBySlug(slug);
  }

  @Get("taxonomies")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "public, max-age=60, stale-while-revalidate=300")
  async getTaxonomies(): Promise<PublicTaxonomiesResponse> {
    return await this.customerCatalogService.getPublicTaxonomies();
  }

  @Get("search")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "public, max-age=15, stale-while-revalidate=60")
  async searchTitles(
    @Query() query: SearchCatalogQueryDto,
  ): Promise<PaginatedResult<CustomerTitleCard>> {
    return await this.customerCatalogService.searchTitles(query);
  }
}
