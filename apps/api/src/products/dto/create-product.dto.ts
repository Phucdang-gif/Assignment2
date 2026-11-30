import {
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ProductStatus, product_size } from '@prisma/client';

export class ProductRecipeItemDto {
  @IsEnum(product_size, { message: 'Kích cỡ công thức phải là S, M hoặc L' })
  size: product_size;

  @IsInt({ message: 'ID nguyên liệu phải là số nguyên' })
  @Min(1, { message: 'ID nguyên liệu không hợp lệ' })
  ingredientId: number;

  @IsInt({ message: 'Định lượng nguyên liệu phải là số nguyên dương' })
  @Min(1, { message: 'Định lượng nguyên liệu phải lớn hơn 0' })
  amount: number;

  @IsOptional()
  @IsString({ message: 'Đơn vị nguyên liệu phải là chuỗi' })
  @MaxLength(20, { message: 'Đơn vị nguyên liệu không được vượt quá 20 ký tự' })
  unit?: string;
}

export class CreateProductDto {
  @IsString({ message: 'Tên sản phẩm phải là chuỗi' })
  @IsNotEmpty({ message: 'Tên sản phẩm không được để trống' })
  @MaxLength(255, { message: 'Tên sản phẩm không được vượt quá 255 ký tự' })
  name: string;

  @IsInt({ message: 'Giá sản phẩm phải là số nguyên' })
  @IsNotEmpty({ message: 'Giá sản phẩm không được để trống' })
  @Min(0, { message: 'Giá sản phẩm không được nhỏ hơn 0' })
  price: number;

  @IsOptional()
  @IsString({ message: 'URL hình ảnh phải là chuỗi' })
  @MaxLength(500, { message: 'URL hình ảnh không được vượt quá 500 ký tự' })
  @Matches(/^(https?:\/\/\S+|\/\S+)$/, { message: 'Định dạng URL không hợp lệ' })
  imageUrl?: string;

  @IsOptional()
  @IsString({ message: 'Mô tả sản phẩm phải là chuỗi' })
  description?: string;

  @IsOptional()
  @IsEnum(ProductStatus, { message: 'Trạng thái sản phẩm không hợp lệ' })
  status?: ProductStatus;

  @IsOptional()
  @IsInt({ message: 'Danh mục sản phẩm không hợp lệ' })
  @Min(1, { message: 'Danh mục sản phẩm không hợp lệ' })
  categoryId?: number;

  @IsOptional()
  @IsArray({ message: 'Công thức pha chế phải là danh sách' })
  @ValidateNested({ each: true })
  @Type(() => ProductRecipeItemDto)
  recipes?: ProductRecipeItemDto[];
}
