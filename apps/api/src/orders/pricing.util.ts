import { BadRequestException, ForbiddenException } from '@nestjs/common';

export const SIZE_SURCHARGE: Record<string, number> = {
  S: 0,
  M: 5000,
  L: 10000,
};

export interface MembershipInfo {
  tier: 'Đồng' | 'Bạc' | 'Vàng' | 'Kim Cương';
  rank: number;
  discountPercent: number;
}

export function getMembershipInfo(loyaltyPoints: number): MembershipInfo {
  const pts = Number(loyaltyPoints || 0);
  if (pts >= 100) {
    return { tier: 'Kim Cương', rank: 3, discountPercent: 15 };
  }
  if (pts >= 50) {
    return { tier: 'Vàng', rank: 2, discountPercent: 10 };
  }
  if (pts >= 20) {
    return { tier: 'Bạc', rank: 1, discountPercent: 5 };
  }
  return { tier: 'Đồng', rank: 0, discountPercent: 0 };
}

export function getTierRank(tier: string): number {
  const normalized = tier.trim().toLowerCase();
  if (normalized === 'kim cương' || normalized === 'kim cuong' || normalized === 'diamond') {
    return 3;
  }
  if (normalized === 'vàng' || normalized === 'vang' || normalized === 'gold') {
    return 2;
  }
  if (normalized === 'bạc' || normalized === 'bac' || normalized === 'silver') {
    return 1;
  }
  if (normalized === 'đồng' || normalized === 'dong' || normalized === 'bronze') {
    return 0;
  }
  return -1;
}

export function isFullDiscountVoucher(promo: {
  discountType: string;
  discountValue: unknown;
}): boolean {
  return promo.discountType === 'PERCENTAGE' && Number(promo.discountValue || 0) >= 100;
}

export interface VoucherEligibilityInput {
  userId?: number | null;
  loyaltyPoints?: number;
  subtotal: number;
  enforceMinOrder?: boolean;
}

export function validatePromotionEligibility(
  promo: any,
  input: VoucherEligibilityInput,
): { promoDiscount: number } {
  const cleanCode = promo?.code ?? '';

  if (!promo || !promo.isActive) {
    throw new BadRequestException(
      `Mã giảm giá "${cleanCode}" không tồn tại hoặc đã ngừng áp dụng`,
    );
  }

  const now = new Date();
  if (now < new Date(promo.startDate) || now > new Date(promo.endDate)) {
    throw new BadRequestException(
      `Mã giảm giá "${cleanCode}" đã hết hạn hoặc chưa đến thời gian áp dụng`,
    );
  }

  // Bảo mật: Voucher giảm 100% (sinh nhật/tri ân) bắt buộc phải gắn đối tượng cụ thể (userId hoặc hạng thành viên)
  if (isFullDiscountVoucher(promo) && promo.assignedUserId == null && !promo.requiredTier) {
    throw new BadRequestException(
      `Mã giảm giá 100% "${cleanCode}" không hợp lệ do chưa gắn đối tượng áp dụng cụ thể`,
    );
  }

  // Kiểm tra voucher gắn thẳng userId
  if (promo.assignedUserId !== null && promo.assignedUserId !== undefined) {
    if (input.userId === null || input.userId === undefined) {
      throw new BadRequestException(
        `Vui lòng đăng nhập để sử dụng mã giảm giá cá nhân "${cleanCode}"`,
      );
    }
    if (BigInt(input.userId) !== BigInt(promo.assignedUserId)) {
      throw new ForbiddenException(
        `Mã giảm giá "${cleanCode}" chỉ áp dụng cho tài khoản được chỉ định`,
      );
    }
  }

  // Kiểm tra voucher gắn hạng thành viên (requiredTier)
  if (promo.requiredTier) {
    if (input.userId === null || input.userId === undefined) {
      throw new BadRequestException(
        `Vui lòng đăng nhập để kiểm tra hạng thành viên cho mã "${cleanCode}"`,
      );
    }
    const requiredRank = getTierRank(String(promo.requiredTier));
    const userMembership = getMembershipInfo(input.loyaltyPoints ?? 0);
    if (requiredRank < 0 || userMembership.rank < requiredRank) {
      throw new ForbiddenException(
        `Mã giảm giá "${cleanCode}" chỉ dành cho thành viên hạng ${promo.requiredTier} trở lên`,
      );
    }
  }

  const minOrderValue = Number(promo.minOrderValue || 0);
  if ((input.enforceMinOrder || input.subtotal > 0) && input.subtotal < minOrderValue) {
    throw new BadRequestException(
      `Đơn hàng cần đạt tối thiểu ${minOrderValue.toLocaleString('vi-VN')}đ để áp dụng mã "${cleanCode}"`,
    );
  }

  const discountValue = Number(promo.discountValue || 0);
  const promoDiscount =
    input.subtotal > 0
      ? promo.discountType === 'PERCENTAGE' || promo.discountType === 'MEMBERSHIP_TIER'
        ? Math.round((input.subtotal * discountValue) / 100)
        : Math.min(input.subtotal, discountValue)
      : 0;

  return { promoDiscount };
}
