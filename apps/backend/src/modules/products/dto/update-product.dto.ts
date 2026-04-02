import { IsString, IsNumber, IsPositive, IsOptional, IsArray, MaxLength, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class UpdateProductDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120)
  name?: string;

  @IsOptional() @IsString() @MaxLength(500)
  description?: string;

  @IsOptional() @IsNumber() @IsPositive() @Type(() => Number)
  price?: number;

  @IsOptional() @IsArray() @IsString({ each: true })
  keywords?: string[];

  @IsOptional() @IsString()
  imageUrl?: string;

  @IsOptional() @IsString() @MaxLength(50)
  sku?: string;
}