import {
  Body,
  Controller,
  Get,
  Optional,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { order_status } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard, Roles } from '../auth/roles.guard';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { OrdersService } from './orders.service';

@Controller('api/orders')
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    @Optional() private readonly jwtService?: JwtService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  create(
    @Body() createOrderDto: CreateOrderDto,
    @Request() req: { user: { userId: number; email: string } },
  ) {
    return this.ordersService.create(createOrderDto, Number(req.user.userId));
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(@Request() req: { user: { userId: number; email: string } }) {
    return this.ordersService.findAllByUser(Number(req.user.userId));
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  findMyOrders(@Request() req: { user: { userId: number; email: string } }) {
    return this.ordersService.findAllByUser(Number(req.user.userId));
  }

  @UseGuards(JwtAuthGuard)
  @Get('barista/queue')
  getBaristaQueue(
    @Request() req: { user: { userId: number; email: string; role?: string } },
  ) {
    return this.ordersService.findBaristaQueue(Number(req.user.userId));
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('barista')
  @Patch(':id/status')
  updateOrderStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateOrderStatusDto: UpdateOrderStatusDto,
    @Request() req: { user: { userId: number; email: string } },
  ) {
    return this.ordersService.baristaUpdateStatus(
      id,
      updateOrderStatusDto.status,
      Number(req.user.userId),
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('barista')
  @Patch('barista/:id/prepare')
  prepareOrder(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: { userId: number; email: string } },
  ) {
    return this.ordersService.baristaUpdateStatus(
      id,
      order_status.PREPARING,
      Number(req.user.userId),
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('barista')
  @Patch('barista/:id/ready')
  readyOrder(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: { userId: number; email: string } },
  ) {
    return this.ordersService.baristaUpdateStatus(
      id,
      order_status.READY,
      Number(req.user.userId),
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('barista')
  @Patch('barista/:id/complete')
  completeOrder(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: { userId: number; email: string } },
  ) {
    return this.ordersService.baristaUpdateStatus(
      id,
      order_status.COMPLETED,
      Number(req.user.userId),
    );
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/cancel')
  cancelOrder(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: { userId: number; email: string } },
  ) {
    return this.ordersService.cancelOrder(id, Number(req.user.userId));
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/retry')
  retryPayment(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: { userId: number; email: string } },
  ) {
    return this.ordersService.retryPayment(id, Number(req.user.userId));
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id/payment-failed')
  markPaymentFailed(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: { userId: number; email: string } },
  ) {
    return this.ordersService.markPaymentFailed(id, Number(req.user.userId));
  }

  @Get('statuses')
  getOrderStatuses() {
    return this.ordersService.getOrderStatuses();
  }

  @Get('voucher/:code')
  validateVoucher(
    @Param('code') code: string,
    @Query('subtotal') subtotal?: string,
    @Request() req?: { headers?: { authorization?: string }; user?: { userId?: number } },
  ) {
    let userId: number | undefined = req?.user?.userId ? Number(req.user.userId) : undefined;
    if (userId === undefined && this.jwtService && req?.headers?.authorization) {
      const authHeader = req.headers.authorization;
      if (authHeader.startsWith('Bearer ')) {
        const token = authHeader.slice(7).trim();
        try {
          const payload = this.jwtService.verify(token);
          const rawId = payload?.sub ?? payload?.userId;
          if (rawId !== undefined && rawId !== null && Number.isFinite(Number(rawId))) {
            userId = Number(rawId);
          }
        } catch {
          // Token hết hạn hoặc không hợp lệ -> coi như chưa đăng nhập
        }
      }
    }
    return this.ordersService.validateVoucher(code, Number(subtotal || 0), userId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('admin/all')
  findAllAdmin(@Query('status') status?: string, @Query('limit') limit?: string) {
    const parsedLimit = limit ? Number(limit) : undefined;
    return this.ordersService.findAllAdmin(
      status,
      Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @Request() req: { user: { userId: number; email: string; role?: string } },
  ) {
    return this.ordersService.findOneForUser(id, Number(req.user.userId));
  }
}