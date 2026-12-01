'use client';
import { API_URL } from '@/services/api';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCartStore } from '@/store/cartStore';
import { useAuthStore } from '@/store/authStore';
import { CHECKOUT_DURATION_MINUTES } from '@/hooks/useCheckoutTimer';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  PlusIcon,
  MinusIcon,
  TrashIcon,
  CoffeeCupIcon,
  BagIcon,
} from '@/components/Icons';

function CartItemQuantityControl({
  quantity,
  max = 999,
  onChange,
  onRemove,
}: {
  quantity: number;
  max?: number;
  onChange: (qty: number) => void;
  onRemove: () => void;
}) {
  const [inputValue, setInputValue] = useState(String(quantity));

  useEffect(() => {
    setInputValue(String(quantity));
  }, [quantity]);

  const commitValue = (val: string) => {
    const parsed = parseInt(val, 10);
    if (isNaN(parsed) || parsed < 1) {
      setInputValue('1');
      onChange(1);
    } else if (parsed > max) {
      setInputValue(String(max));
      onChange(max);
    } else {
      setInputValue(String(parsed));
      onChange(parsed);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (/^\d*$/.test(val)) {
      setInputValue(val);
      const parsed = parseInt(val, 10);
      if (!isNaN(parsed) && parsed >= 1) {
        onChange(Math.min(max, parsed));
      }
    }
  };

  return (
    <div className="flex items-center border border-[#E8DFD8] rounded-xl bg-[#FDFBF7] p-1 shadow-inner focus-within:border-[#8D6E63] focus-within:ring-1 focus-within:ring-[#8D6E63] transition-all">
      <button
        type="button"
        onClick={() => {
          if (quantity > 1) {
            onChange(quantity - 1);
          } else {
            onRemove();
          }
        }}
        className="w-7 h-7 flex items-center justify-center text-[#8D6E63] hover:bg-white hover:text-[#3E2723] rounded-lg transition cursor-pointer"
        aria-label="Giảm số lượng"
        title="Giảm 1"
      >
        <MinusIcon className="w-3.5 h-3.5" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={inputValue}
        onChange={handleInputChange}
        onBlur={() => commitValue(inputValue)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            (e.target as HTMLInputElement).blur();
          }
        }}
        className="w-10 text-center text-sm font-bold text-[#3E2723] bg-transparent focus:outline-none focus:bg-white rounded px-0.5 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none transition-colors"
        aria-label="Nhập số lượng trực tiếp"
        title={`Tối đa: ${max}`}
      />
      <button
        type="button"
        onClick={() => onChange(Math.min(max, quantity + 1))}
        disabled={quantity >= max}
        className="w-7 h-7 flex items-center justify-center text-[#8D6E63] hover:bg-white hover:text-[#3E2723] rounded-lg disabled:opacity-30 disabled:cursor-not-allowed transition cursor-pointer"
        aria-label="Tăng số lượng"
        title={quantity >= max ? `Đã đạt giới hạn tồn kho (${max})` : 'Tăng 1'}
      >
        <PlusIcon className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export default function CartPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const {
    items = [],
    checkoutItems = [],
    removeFromCart,
    updateQuantity,
    startCheckout,
    restoreCheckoutToCart,
  } = useCartStore();

  const { user, token } = useAuthStore();
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [voucherInput, setVoucherInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState<{
    code: string;
    discountAmount: number;
    description?: string;
    discountType?: string;
    discountValue?: number;
    minOrderValue?: number;
  } | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [isValidatingVoucher, setIsValidatingVoucher] = useState(false);
  const [cartAlert, setCartAlert] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const isSubmittingRef = useRef(false);
  const isNavigatingRef = useRef(false);

  useEffect(() => {
    if (isNavigatingRef.current) return;

    const status = searchParams.get('status');
    const reason = searchParams.get('reason');

    if (status === 'cancelled' || status === 'restored' || reason === 'timeout' || reason === 'payos_timeout') {
      const store = useCartStore.getState();
      const orderIdParam = searchParams.get('orderId');
      const cancelId = orderIdParam ? Number(orderIdParam) : store.pendingOrderId;

      if (cancelId && token) {
        fetch(`${API_URL}/orders/${cancelId}/cancel`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}` },
        }).catch((e) => console.error('Lỗi hoàn trả tồn kho PayOS:', e));
      }

      if (typeof restoreCheckoutToCart === 'function') {
        restoreCheckoutToCart();
      } else if (store && typeof store.restoreCheckoutToCart === 'function') {
        store.restoreCheckoutToCart();
      }

      if (reason === 'timeout') {
        setNoticeMessage(
          '⏱️ Đã hết thời gian giữ đơn hàng (5 phút). Các sản phẩm đã được tự động hoàn lại vào giỏ hàng của bạn!'
        );
      } else if (status === 'restored') {
        setNoticeMessage(
          '↩️ Đã hoàn trả món về giỏ hàng thành công.'
        );
      } else {
        setNoticeMessage(
          '⚠️ Quá trình thanh toán qua PayOS đã hết hạn hoặc bị hủy. Các sản phẩm đã được tự động hoàn lại vào giỏ hàng.'
        );
      }
      window.history.replaceState({}, '', '/cart');
    } else if (items.length === 0 && checkoutItems.length > 0) {
      const store = useCartStore.getState();
      const isExpired = !store.checkoutExpiresAt || store.checkoutExpiresAt <= Date.now();

      if (isExpired) {
        const cancelId = store.pendingOrderId;
        if (cancelId && token) {
          fetch(`${API_URL}/orders/${cancelId}/cancel`, {
            method: 'PATCH',
            headers: { Authorization: `Bearer ${token}` },
          }).catch((e) => console.error('Lỗi hoàn trả tồn kho khi hết hạn:', e));
        }

        if (typeof restoreCheckoutToCart === 'function') {
          restoreCheckoutToCart();
        } else if (store && typeof store.restoreCheckoutToCart === 'function') {
          store.restoreCheckoutToCart();
        }
      }
    }
  }, [searchParams, restoreCheckoutToCart, items.length, checkoutItems.length, token]);

  const safeItems = items || [];
  const totalItemsCount = safeItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const subtotal = safeItems.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
    0
  );

  const loyaltyPoints = Number(user?.loyaltyPoints || 0);
  const discountPercent =
    loyaltyPoints >= 100 ? 15 : loyaltyPoints >= 50 ? 10 : loyaltyPoints >= 20 ? 5 : 0;
  const membershipTier =
    loyaltyPoints >= 100
      ? 'Kim Cương'
      : loyaltyPoints >= 50
      ? 'Vàng'
      : loyaltyPoints >= 20
      ? 'Bạc'
      : 'Đồng';

  const memberDiscount = Math.round((subtotal * discountPercent) / 100);
  const voucherDiscount = useMemo(() => {
    if (!appliedVoucher) return 0;
    if (appliedVoucher.minOrderValue && subtotal < appliedVoucher.minOrderValue) {
      return 0;
    }
    if (appliedVoucher.discountType === 'PERCENTAGE' || appliedVoucher.discountType === 'MEMBERSHIP_TIER') {
      return Math.round((subtotal * (appliedVoucher.discountValue || 0)) / 100);
    }
    if (appliedVoucher.discountType === 'FIXED_AMOUNT' || appliedVoucher.discountValue) {
      return Math.min(subtotal, appliedVoucher.discountValue || appliedVoucher.discountAmount || 0);
    }
    return Number(appliedVoucher.discountAmount || 0);
  }, [appliedVoucher, subtotal]);
  const totalDiscount = Math.min(subtotal, memberDiscount + voucherDiscount);
  const grandTotal = Math.max(0, subtotal - totalDiscount);

  const handleApplyVoucher = async () => {
    const cleanCode = voucherInput.trim().toUpperCase();
    if (!cleanCode) return;
    setVoucherError(null);
    setIsValidatingVoucher(true);
    try {
      const res = await fetch(
        `${API_URL}/orders/voucher/${encodeURIComponent(cleanCode)}?subtotal=${subtotal}`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        },
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Mã giảm giá không hợp lệ');
      }
      setAppliedVoucher({
        code: data.code,
        discountAmount: Number(data.discountAmount || 0),
        description: data.description,
        discountType: data.discountType,
        discountValue: Number(data.discountValue || 0),
        minOrderValue: Number(data.minOrderValue || 0),
      });
      setCartAlert({
        type: 'success',
        message: `Áp dụng thành công mã "${data.code}"! Giảm ${Number(data.discountAmount || 0).toLocaleString('vi-VN')}đ`,
      });
    } catch (err: unknown) {
      setAppliedVoucher(null);
      setVoucherError(err instanceof Error ? err.message : 'Không thể áp dụng mã');
    } finally {
      setIsValidatingVoucher(false);
    }
  };

  const handleRemoveVoucher = () => {
    setAppliedVoucher(null);
    setVoucherInput('');
    setVoucherError(null);
    setCartAlert(null);
  };

  // Kiểm tra xem có sản phẩm nào đang vượt quá số lượng tồn kho hay không
  const hasOverStockItem = safeItems.some((item) => {
    if (item.stock === undefined || item.stock === null) return false;
    const sameItems = safeItems.filter((i) => Number(i.productId) === Number(item.productId));
    const allSameStock = sameItems.every((i) => i.stock === item.stock);
    if (allSameStock) {
      const sameProductTotalQty = sameItems.reduce((sum, i) => sum + Number(i.quantity || 0), 0);
      return sameProductTotalQty > Number(item.stock);
    }
    const sameVariantQty = safeItems
      .filter((i) => Number(i.productId) === Number(item.productId) && i.size === item.size)
      .reduce((sum, i) => sum + Number(i.quantity || 0), 0);
    return sameVariantQty > Number(item.stock);
  });

  const handleProceedToCheckout = async () => {
    if (safeItems.length === 0 || isSubmitting || isSubmittingRef.current || isNavigatingRef.current) return;

    if (hasOverStockItem) {
      setCartAlert({
        type: 'error',
        message: 'Một số sản phẩm trong giỏ hàng vượt quá số lượng tồn kho hiện có. Vui lòng điều chỉnh lại số lượng!',
      });
      return;
    }

    if (!token) {
      setCartAlert({
        type: 'error',
        message: 'Vui lòng đăng nhập để tiến hành thanh toán đơn hàng.',
      });
      router.push('/login?redirect=/cart');
      return;
    }

    if (appliedVoucher && appliedVoucher.minOrderValue && subtotal < appliedVoucher.minOrderValue) {
      setCartAlert({
        type: 'error',
        message: `Đơn hàng cần đạt tối thiểu ${appliedVoucher.minOrderValue.toLocaleString('vi-VN')}đ để áp dụng voucher "${appliedVoucher.code}". Vui lòng chọn thêm món hoặc gỡ bỏ voucher.`,
      });
      return;
    }

    try {
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      setCartAlert(null);
      const orderResponse = await fetch(`${API_URL}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          items: safeItems.map((item) => ({
            productId: item.productId,
            size: item.size,
            qty: Number(item.quantity),
            price: Number(item.price),
            toppings: item.toppings || [],
          })),
          ...(appliedVoucher ? { voucherCode: appliedVoucher.code } : {}),
        }),
      });

      if (orderResponse.status === 401) {
        useAuthStore.getState().logout();
        isNavigatingRef.current = false;
        isSubmittingRef.current = false;
        setIsSubmitting(false);
        router.push('/login?redirect=/cart');
        return;
      }

      const orderData = await orderResponse.json();

      if (!orderResponse.ok) {
        throw new Error(
          Array.isArray(orderData.message)
            ? orderData.message.join(', ')
            : orderData.message || 'Không thể tạo đơn hàng giữ kho'
        );
      }

      const orderId = Number(orderData.orderId);
      const orderTotal = Number(orderData.total);
      const orderRawTotal = Number(orderData.rawTotal ?? orderData.subtotal ?? 0);
      const orderDiscount = Number(orderData.discount ?? orderData.discountAmount ?? 0);

      isNavigatingRef.current = true;

      const store = useCartStore.getState();
      const orderSummary = {
        total: orderTotal,
        rawTotal: orderRawTotal,
        discount: orderDiscount,
      };

      if (typeof startCheckout === 'function') {
        startCheckout(CHECKOUT_DURATION_MINUTES, orderId, orderSummary);
      } else if (store && typeof store.startCheckout === 'function') {
        store.startCheckout(CHECKOUT_DURATION_MINUTES, orderId, orderSummary);
      }

      router.push('/checkout');
    } catch (err: unknown) {
      isNavigatingRef.current = false;
      isSubmittingRef.current = false;
      setIsSubmitting(false);
      setCartAlert({
        type: 'error',
        message: (err as Error)?.message || 'Có lỗi xảy ra khi kiểm tra tồn kho.',
      });
    }
  };

  if (safeItems.length === 0) {
    const hasActiveCheckout = checkoutItems.length > 0;
    return (
      <main className="min-h-screen bg-[#FBF8F2] py-16 px-4 text-center flex items-center justify-center">
        <div className="bg-white border border-[#E8DFD8] rounded-3xl p-8 sm:p-12 max-w-md w-full shadow-sm space-y-5">
          {noticeMessage && (
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-xs sm:text-sm text-amber-900 text-left font-medium leading-relaxed">
              {noticeMessage}
            </div>
          )}

          {hasActiveCheckout ? (
            <>
              <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center mx-auto text-3xl">
                ⏱️
              </div>
              <h1 className="text-2xl font-extrabold text-[#3E2723]">
                Đơn hàng đang chờ thanh toán
              </h1>
              <p className="text-sm text-[#756C65]">
                Món của bạn đang được giữ ở trang thanh toán (giữ kho 5 phút).
              </p>
              <div className="pt-2 flex flex-col gap-2.5">
                <Link
                  href="/checkout"
                  className="w-full inline-flex items-center justify-center gap-2 bg-[#763A1E] hover:bg-[#5C2D17] text-white font-bold px-6 py-3.5 rounded-xl transition shadow-md text-sm"
                >
                  <span>Tiếp tục thanh toán</span>
                  <ArrowRightIcon className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    const store = useCartStore.getState();
                    if (store.pendingOrderId && token) {
                      fetch(`${API_URL}/orders/${store.pendingOrderId}/cancel`, {
                        method: 'PATCH',
                        headers: { Authorization: `Bearer ${token}` },
                      }).catch(() => {});
                    }
                    if (typeof restoreCheckoutToCart === 'function') {
                      restoreCheckoutToCart();
                    } else if (store && typeof store.restoreCheckoutToCart === 'function') {
                      store.restoreCheckoutToCart();
                    }
                  }}
                  className="w-full text-xs text-[#8D6E63] hover:text-[#3E2723] font-semibold py-2 cursor-pointer"
                >
                  ↩️ Hủy giữ món & hoàn về giỏ hàng
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="w-16 h-16 rounded-full bg-[#F5F0E6] text-[#8D6E63] flex items-center justify-center mx-auto">
                <BagIcon className="w-8 h-8" />
              </div>
              <h1 className="text-2xl font-extrabold text-[#3E2723]">
                Giỏ hàng của bạn đang trống
              </h1>
              <p className="text-sm text-[#756C65]">
                Hãy khám phá thực đơn cà phê và đồ uống đặc biệt của BrewLite để thêm món yêu thích nhé!
              </p>
              <div className="pt-2">
                <Link
                  href="/#menu"
                  className="inline-flex items-center gap-2 bg-[#3E2723] hover:bg-[#2E1C12] text-white font-bold px-6 py-3 rounded-xl transition shadow-md shadow-[#3E2723]/20 text-sm"
                >
                  <span>Khám phá Menu ngay</span>
                  <ArrowRightIcon className="w-4 h-4" />
                </Link>
              </div>
            </>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#FBF8F2] py-8 px-4 sm:px-6 lg:px-8 text-[#1F1F1F]">
      <div className="max-w-6xl mx-auto space-y-6">

        {noticeMessage && (
          <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start justify-between gap-3 text-amber-900 shadow-sm animate-fade-in">
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <span className="text-xl">⚠️</span>
              <span>{noticeMessage}</span>
            </div>
            <button
              onClick={() => setNoticeMessage(null)}
              className="text-amber-700 hover:text-amber-950 font-bold text-sm px-2 py-0.5 rounded cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {cartAlert && (
          <div
            className={`p-4 rounded-2xl flex items-start justify-between gap-3 shadow-sm animate-fade-in border ${
              cartAlert.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <span className="text-xl">{cartAlert.type === 'error' ? '⚠️' : '✅'}</span>
              <span>{cartAlert.message}</span>
            </div>
            <button
              onClick={() => setCartAlert(null)}
              className={`font-bold text-sm px-2 py-0.5 rounded cursor-pointer ${
                cartAlert.type === 'error'
                  ? 'text-red-700 hover:text-red-950'
                  : 'text-emerald-700 hover:text-emerald-950'
              }`}
            >
              ✕
            </button>
          </div>
        )}

        {hasOverStockItem && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-start justify-between gap-3 text-red-900 shadow-sm animate-fade-in">
            <div className="flex items-center gap-2.5 text-sm font-medium">
              <span className="text-xl">⚠️</span>
              <span>Một số món trong giỏ hàng đang vượt quá số lượng tồn kho còn lại. Vui lòng điều chỉnh giảm số lượng trước khi thanh toán.</span>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <Link
            href="/#menu"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#8D6E63] hover:text-[#3E2723] transition-colors group"
          >
            <ArrowLeftIcon className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
            <span>Tiếp tục chọn món</span>
          </Link>

          <h1 className="text-3xl font-extrabold text-[#3E2723] tracking-tight">
            Giỏ hàng ({totalItemsCount})
          </h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          <div className="lg:col-span-7 xl:col-span-8 space-y-4">
            {safeItems.map((item) => {
              const itemTotal = Number(item.price) * Number(item.quantity);
              const otherQtySameProduct = safeItems
                .filter(
                  (i) =>
                    Number(i.productId) === Number(item.productId) &&
                    i.cartItemId !== item.cartItemId
                )
                .reduce((sum, i) => sum + Number(i.quantity || 0), 0);

              const hasStockLimit = item.stock !== undefined && item.stock !== null;
              const itemStock = hasStockLimit ? Math.max(0, Number(item.stock)) : 999;
              const sameItems = safeItems.filter((i) => Number(i.productId) === Number(item.productId));
              const allSameStock = sameItems.every((i) => i.stock === item.stock);
              const maxAllowed = hasStockLimit
                ? allSameStock
                  ? Math.max(1, itemStock - otherQtySameProduct)
                  : itemStock
                : 999;
              const isOverStock = hasStockLimit && item.quantity > maxAllowed;

              return (
                <div
                  key={item.cartItemId}
                  className={`bg-white border rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 shadow-sm hover:shadow-md transition-shadow ${
                    isOverStock ? 'border-red-300 ring-1 ring-red-300 bg-red-50/20' : 'border-[#E8DFD8]'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-[#F5F0E6] flex-shrink-0 flex items-center justify-center">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <CoffeeCupIcon className="w-8 h-8 text-[#8D6E63]" />
                      )}
                    </div>

                    <div className="space-y-1 min-w-0">
                      <h3 className="font-bold text-base sm:text-lg text-[#3E2723] truncate">
                        {item.name}
                      </h3>
                      <div className="flex flex-wrap gap-1.5 text-xs text-[#756C65]">
                        <span className="bg-[#F5F0E6] px-2 py-0.5 rounded-md font-medium">
                          Size {item.size}
                        </span>
                        {item.toppings && item.toppings.length > 0 && (
                          <span className="bg-[#F5F0E6] px-2 py-0.5 rounded-md">
                            +{item.toppings.join(', ')}
                          </span>
                        )}
                        {hasStockLimit && (
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                            isOverStock
                              ? 'bg-red-100 text-red-700'
                              : 'bg-emerald-50 text-emerald-800'
                          }`}>
                            Kho còn: {itemStock}
                          </span>
                        )}
                      </div>
                      <p className="font-extrabold text-sm sm:text-base text-[#8D6E63]">
                        {Number(item.price).toLocaleString('vi-VN')}đ
                      </p>
                      {isOverStock && (
                        <p className="text-[11px] font-bold text-red-600">
                          ⚠️ Vượt quá tồn kho có thể đặt (tối đa {maxAllowed})
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3 sm:gap-6 flex-shrink-0">
                    <CartItemQuantityControl
                      quantity={item.quantity}
                      max={maxAllowed}
                      onChange={(newQty) => updateQuantity(item.cartItemId, newQty)}
                      onRemove={() => removeFromCart(item.cartItemId)}
                    />

                    <div className="text-right min-w-[80px]">
                      <div className="font-black text-sm sm:text-base text-[#3E2723]">
                        {itemTotal.toLocaleString('vi-VN')}đ
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeFromCart(item.cartItemId)}
                      className="text-[#BCAAA4] hover:text-red-600 transition-colors p-1 cursor-pointer"
                      title="Xóa món"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-5 xl:col-span-4 sticky top-6">
            <div className="bg-white border border-[#E8DFD8] rounded-3xl p-6 shadow-sm space-y-5">
              <h2 className="text-lg font-bold text-[#3E2723] pb-3 border-b border-[#E8DFD8]">
                Tóm tắt đơn hàng
              </h2>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between text-[#5C4D44]">
                  <span>Tổng tiền ({totalItemsCount} sản phẩm)</span>
                  <span className="font-bold text-[#2E1810]">
                    {subtotal.toLocaleString('vi-VN')}đ
                  </span>
                </div>

                {memberDiscount > 0 && (
                  <div className="flex justify-between text-[#5C4D44]">
                    <span>
                      Giảm giá thành viên {user ? `(${membershipTier} -${discountPercent}%)` : ''}
                    </span>
                    <span className="font-semibold text-emerald-600">
                      -{memberDiscount.toLocaleString('vi-VN')}đ
                    </span>
                  </div>
                )}

                {voucherDiscount > 0 && (
                  <div className="flex justify-between text-[#5C4D44]">
                    <span>Voucher ({appliedVoucher?.code})</span>
                    <span className="font-semibold text-emerald-600">
                      -{voucherDiscount.toLocaleString('vi-VN')}đ
                    </span>
                  </div>
                )}

                {memberDiscount === 0 && voucherDiscount === 0 && (
                  <div className="flex justify-between text-[#5C4D44]">
                    <span>Giảm giá</span>
                    <span className="text-[#8D6E63]">0đ</span>
                  </div>
                )}
              </div>

              {/* Ô nhập Voucher */}
              <div className="pt-2 border-t border-[#E8DFD8] space-y-2.5">
                <label className="block text-xs font-bold text-[#5C4D44] uppercase tracking-wider">
                  Mã giảm giá / Voucher
                </label>

                {appliedVoucher ? (
                  <div
                    className={`flex items-center justify-between p-3 rounded-xl border ${
                      appliedVoucher.minOrderValue && subtotal < appliedVoucher.minOrderValue
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-bold text-xs">
                        <span>🎟️</span>
                        <span>{appliedVoucher.code}</span>
                      </div>
                      <p
                        className={`text-[11px] truncate mt-0.5 ${
                          appliedVoucher.minOrderValue && subtotal < appliedVoucher.minOrderValue
                            ? 'text-amber-700 font-medium'
                            : 'text-emerald-700'
                        }`}
                      >
                        {appliedVoucher.minOrderValue && subtotal < appliedVoucher.minOrderValue
                          ? `Đơn cần tối thiểu ${appliedVoucher.minOrderValue.toLocaleString('vi-VN')}đ (còn thiếu ${(appliedVoucher.minOrderValue - subtotal).toLocaleString('vi-VN')}đ)`
                          : (appliedVoucher.description || `Đã giảm ${voucherDiscount.toLocaleString('vi-VN')}đ`)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveVoucher}
                      className="text-xs text-red-600 hover:text-red-800 font-semibold px-2 py-1 rounded-lg hover:bg-red-50 transition cursor-pointer"
                    >
                      Gỡ bỏ
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={voucherInput}
                        onChange={(e) => {
                          setVoucherInput(e.target.value.toUpperCase());
                          if (voucherError) setVoucherError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleApplyVoucher();
                          }
                        }}
                        placeholder="Nhập mã (VD: WELCOME10)"
                        disabled={isValidatingVoucher}
                        className="flex-1 min-w-0 px-3 py-2 text-xs border border-[#E8DFD8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#3E2723] uppercase font-mono placeholder:normal-case placeholder:font-sans bg-[#FDFBF7]"
                      />
                      <button
                        type="button"
                        onClick={handleApplyVoucher}
                        disabled={!voucherInput.trim() || isValidatingVoucher}
                        className="bg-[#3E2723] hover:bg-[#2E1C12] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold px-3.5 py-2 rounded-xl transition cursor-pointer flex-shrink-0"
                      >
                        {isValidatingVoucher ? '...' : 'Áp dụng'}
                      </button>
                    </div>

                    {voucherError && (
                      <p className="text-[11px] font-medium text-red-600 flex items-center gap-1">
                        <span>⚠️</span>
                        <span>{voucherError}</span>
                      </p>
                    )}

                    <div className="flex items-center gap-1.5 text-[11px] text-[#8D6E63]">
                      <span>Gợi ý:</span>
                      {['WELCOME10', 'GIAM20K', 'VIPGOLD'].map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => {
                            setVoucherInput(code);
                            if (voucherError) setVoucherError(null);
                          }}
                          className="px-1.5 py-0.5 bg-[#F5F0E6] hover:bg-[#E8DFD8] text-[#3E2723] rounded font-mono text-[10px] font-semibold transition cursor-pointer"
                        >
                          {code}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {!user && (
                <p className="text-[11px] text-[#8D6E63] bg-[#FDFBF7] p-2.5 rounded-xl border border-[#E8DFD8] leading-relaxed">
                  💡 <strong>Đăng nhập</strong> để tự động nhận ưu đãi giảm giá theo điểm tích lũy thành viên (lên đến 15%).
                </p>
              )}

              <hr className="border-[#E8DFD8]" />

              <div className="flex justify-between items-baseline">
                <span className="font-bold text-base text-[#3E2723]">
                  Tổng cộng
                </span>
                <span className="font-extrabold text-2xl text-[#3E2723]">
                  {grandTotal.toLocaleString('vi-VN')}đ
                </span>
              </div>

              <button
                type="button"
                disabled={isSubmitting || hasOverStockItem}
                onClick={handleProceedToCheckout}
                className="w-full bg-[#3E2723] hover:bg-[#2E1C12] disabled:opacity-50 disabled:pointer-events-none text-white font-bold py-3.5 px-4 rounded-xl transition shadow-md shadow-[#3E2723]/20 hover:-translate-y-0.5 active:translate-y-0 text-center flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>
                  {isSubmitting
                    ? 'Đang kiểm tra tồn kho...'
                    : hasOverStockItem
                    ? 'Vượt tồn kho, hãy chỉnh lại'
                    : 'Thanh toán'}
                </span>
                <ArrowRightIcon className="w-4 h-4" />
              </button>

              <Link
                href="/#menu"
                className="block text-center text-xs font-semibold text-[#8D6E63] hover:text-[#3E2723] hover:underline"
              >
                Tiếp tục mua sắm
              </Link>
            </div>
          </div>

        </div>

      </div>
    </main>
  );
}
