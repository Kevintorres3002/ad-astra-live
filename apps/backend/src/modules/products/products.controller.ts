import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentVendor } from '../auth/decorators/current-vendor.decorator';
import { ProductStatus } from '@prisma/client';

@Controller({ path: 'products', version: '1' })
@UseGuards(JwtAuthGuard)
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@CurrentVendor('id') vendorId: string, @Body() dto: CreateProductDto) {
    return this.productsService.create(vendorId, dto);
  }

  @Get()
  findAll(
    @CurrentVendor('id') vendorId: string,
    @Query('status') status?: ProductStatus,
  ) {
    return this.productsService.findAll(vendorId, status);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentVendor('id') vendorId: string,
  ) {
    return this.productsService.findOne(id, vendorId);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentVendor('id') vendorId: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.productsService.update(id, vendorId, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentVendor('id') vendorId: string,
  ) {
    return this.productsService.remove(id, vendorId);
  }

  // ─── Live Controls ─────────────────────────────────────────────────────
  @Post(':id/activate')
  activate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentVendor('id') vendorId: string,
  ) {
    return this.productsService.activateProduct(id, vendorId);
  }

  @Post(':id/deactivate')
  deactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentVendor('id') vendorId: string,
  ) {
    return this.productsService.deactivateProduct(id, vendorId);
  }

  @Post(':id/restock')
  restock(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentVendor('id') vendorId: string,
    @Body('stock') stock: number,
  ) {
    return this.productsService.restockProduct(id, vendorId, stock);
  }
}
