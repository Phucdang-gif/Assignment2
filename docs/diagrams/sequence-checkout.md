# Thiết Kế Sequence Diagram: Đặt và Thanh Toán Đơn Hàng (Task 2.2)

> **Dự án**: BrewLite – Coffee Ordering System  
> **Học phần**: Công nghệ Phần mềm (Software Engineering) – Assignment 2  
> **Nhiệm vụ**: **Task 2.2 – Sequence Diagram cho Use-Case Trọng Tâm (Task 1.3)**  
> **Phiên bản**: 2.0 (Đồng bộ 100% với mã nguồn thực tế & chuẩn UML 2.0)  
> **Tệp mã nguồn PlantUML**: [`docs/diagrams/sequence-checkout.puml`](./sequence-checkout.puml)  
> **Tệp ảnh Vector SVG**: [`docs/diagrams/sequence-checkout.svg`](./sequence-checkout.svg)  

---

## 1. Giới thiệu tổng quan

Tài liệu này hiện thực hóa **Task 2.2** trong khuôn khổ Assignment 2, mô hình hóa chính xác trình tự tương tác thời gian thực giữa các thành phần kiến trúc hệ thống BrewLite khi thực thi Use-Case trọng tâm **"Đặt và thanh toán đơn hàng"** (đã được đặc tả tại Task 1.3) theo đúng mã nguồn triển khai thực tế.

Sơ đồ thể hiện đầy đủ:
- **5 Lifelines chuẩn kiến trúc (đáp ứng tối thiểu Mục 4.2 đề bài)**: `Customer` $\rightarrow$ `Next.js UI` $\rightarrow$ `NestJS API` $\rightarrow$ `Database (PostgreSQL / Prisma)` $\rightarrow$ `Payment Service (PayOS / MoMo)`.
- **Kiểm tra giỏ hàng, Voucher & Tạo đơn giữ kho 5 phút ngay từ `/cart`**: Xác thực JWT (`JwtAuthGuard`), kiểm tra tồn kho sơ bộ ở Client (`hasOverStockItem`), áp dụng mã khuyến mãi (`Promotion`), dọn đơn `PENDING` quá hạn và thực thi `prisma.$transaction` (có retry OCC tối đa 3 lần).
- **Cơ chế hủy giữ đơn & hoàn kho (`Stock Rollback`)**: Khi hết 5 phút đếm ngược trên `/checkout`, khách bấm quay lại `/cart`, hoặc hủy từ cổng PayOS, hệ thống gọi `PATCH /api/orders/:id/cancel` để chuyển đơn sang `CANCELLED` và hoàn trả `Ingredient.stock`.
- **Thanh toán đa phương thức, nhánh `alt` thành công/thất bại & chống trùng lặp hai lớp**:
  - **Đơn 0đ / Thanh toán mô phỏng (`POST /api/payments`)**: Dùng `idempotencyKey` (UUID v4) trong request body, trả kết quả cũ (`idempotent: true`) nếu gửi trùng.
  - **PayOS VietQR / Ví MoMo (`create-payos-link`, `momo-payment`)**: Luồng bất đồng bộ gồm tạo link/QR $\rightarrow$ nhánh `alt` tạo phiên thất bại/timeout (`504`/`400`) vs thành công $\rightarrow$ khách thanh toán trên `Payment Service` $\rightarrow$ nhánh `alt` thanh toán thành công (Webhook/IPN ký số `payOS.webhooks.verify` / `HMAC-SHA256` + `payos-verify` polling + `tx.order.updateMany` trong `markOrderAsPaid()`) vs thất bại/hủy (`PATCH /api/orders/:id/cancel` hoàn kho).

---

## 2. Sơ đồ tương tác tuần tự (Sequence Diagram)

### 2.1. Hình ảnh trực quan

![Sequence Diagram - Đặt và thanh toán đơn hàng](./sequence-checkout.svg)

---

## 3. Các thành phần Lifelines

| Lifeline | Loại | Vai trò & Trách nhiệm trong hệ thống |
| :--- | :--- | :--- |
| **Customer** | Actor | Người dùng cuối tương tác trên trình duyệt: duyệt giỏ hàng, áp dụng voucher, bấm thanh toán, chọn phương thức và quét mã QR / xác nhận trên ứng dụng ngân hàng hoặc MoMo. |
| **Next.js UI** | Client Application | Ứng dụng Frontend (`apps/web`, Next.js App Router + Zustand Store persisted trên `localStorage`): quản lý giỏ hàng (`useCartStore`) và token (`useAuthStore`), kiểm tra tồn kho sơ bộ, giữ phiên đếm ngược 5 phút (`useCheckoutTimer`), sinh `idempotencyKey` UUID v4 cho đơn 0đ/mock, redirect cổng thanh toán và polling đối soát kết quả. |
| **NestJS API** | Backend Service | Máy chủ ứng dụng trung tâm (`apps/api`): xác thực JWT (`JwtAuthGuard`), validate DTO (`ValidationPipe`), kiểm tra quyền sở hữu đơn (`assertOrderAccess`), quản lý transaction trừ/hoàn kho nguyên liệu, kết nối PayOS/MoMo và xác thực chữ ký Webhook/IPN. |
| **Database** | Persistence Layer | Cơ sở dữ liệu PostgreSQL truy xuất qua Prisma ORM: thực thi Atomic Transaction (`$transaction`), quản lý tồn kho nguyên liệu (`Ingredient.stock`), khóa lạc quan (`Product.version`), bảng `Order`, `OrderItem`, `OrderItemTopping`, `Promotion`, `Payment` và `LoyaltyTransaction`. |
| **Payment Service** | External Gateway | Cổng thanh toán **PayOS (VietQR)** và **Ví MoMo Sandbox**: sinh mã QR/đường dẫn thanh toán, xử lý giao dịch từ người dùng và gửi thông báo kết quả bất đồng bộ qua Webhook/IPN có ký số `HMAC-SHA256` (song song hỗ trợ thanh toán mô phỏng cho môi trường test/đơn 0đ). |

---

## 4. Đặc tả chi tiết các giai đoạn tương tác

### Giai đoạn 1: Kiểm tra giỏ hàng, JWT & Tạo đơn giữ kho 5 phút (`/cart` $\rightarrow$ `/checkout`)
1. **(Tùy chọn) Áp dụng Voucher**: Trên `/cart`, khách nhập mã khuyến mãi và gọi `GET /api/orders/voucher/:code?subtotal=...` để tra cứu bảng `Promotion`.
2. **Kiểm tra điều kiện phía Client**: Khi khách bấm *"Thanh toán"*, `Next.js UI` đọc `useCartStore` và `useAuthStore` trong `localStorage`:
   - **Nhánh E1 (Giỏ hàng rỗng)**: Hiển thị trạng thái giỏ hàng trống (Empty State).
   - **Nhánh vượt tồn kho (`hasOverStockItem`)**: Khóa nút và cảnh báo đỏ yêu cầu điều chỉnh số lượng.
   - **Nhánh E2 (Chưa đăng nhập / thiếu token)**: Chuyển hướng sang `/login?redirect=/cart`, giữ nguyên giỏ hàng.
3. **Tạo đơn giữ kho trong Atomic Transaction (`POST /api/orders`)**:
   - `Next.js UI` gửi `POST /api/orders` kèm Bearer JWT, danh sách `items` và `voucherCode?`.
   - `NestJS API` xác thực chữ ký & hạn JWT qua `JwtAuthGuard`: nếu `401 Unauthorized`, UI xóa token (`logout()`) và chuyển hướng `/login?redirect=/cart`.
   - Sau khi validate `CreateOrderDto` (`ValidationPipe`), `OrdersService.create()` tự dọn các đơn `PENDING` quá hạn (5–6 phút) rồi mở `prisma.$transaction` (tự retry tối đa 3 lần khi xung đột OCC):
     - Đọc `Product` (`status`, `version`), công thức `ProductRecipeItem` + `Ingredient.stock`, `Topping` và `Promotion`.
     - **Nhánh E3 (Thiếu nguyên liệu / món ngưng phục vụ / xung đột `version` sau 3 lần thử)**: `ROLLBACK` 100%, trả về `400` / `409 Conflict`.
     - **Nhánh hợp lệ**: Trừ `Ingredient.stock` nguyên tử, tăng `Product.version += 1` (OCC), tự tính lại đơn giá & chiết khấu phía server, tạo `Order (PENDING)`, `OrderItem`, `OrderItemTopping` và `COMMIT`, trả `201 Created (orderId, total)`.
4. **Mở `/checkout` & cơ chế hủy giữ đơn (5 phút)**:
   - UI gọi `startCheckout(5 phút, orderId)`, chuyển sang `/checkout`, đồng bộ `GET /api/auth/me` & `GET /api/orders/:id` và bật đồng hồ đếm ngược 5 phút.
   - Nếu hết 5 phút hoặc khách bấm *"Quay lại giỏ hàng"*, UI gọi `PATCH /api/orders/:id/cancel` để chuyển đơn sang `CANCELLED`, hoàn trả `Ingredient.stock` trong `$transaction` và khôi phục giỏ hàng (`restoreCheckoutToCart()`).

### Giai đoạn 2: Thanh toán PayOS / MoMo, Idempotency & Đồng bộ kết quả (`/checkout` $\rightarrow$ `/orders/:id`)
1. Trên trang `/checkout`, khách hàng chọn phương thức (`VIETQR` hoặc `MOMO`) và bấm *"Thanh toán ngay"*:
   - **Nhánh A – Đơn hàng 0đ hoặc thanh toán mô phỏng (`POST /api/payments`)**:
     - `Next.js UI` sinh `idempotencyKey` (UUID v4) gửi trong body `POST /api/payments`.
     - `NestJS API` kiểm tra quyền chủ đơn (`assertOrderAccess`) và tra `Payment` theo `idempotencyKey`:
       - **Nhánh A2 (Key đã tồn tại)**: Trả ngay kết quả cũ (`idempotent: true`), không xử lý lần 2.
       - **Nhánh Key mới**: Gọi `markOrderAsPaid()` trong `$transaction`, trả `200 OK` $\rightarrow$ UI xóa giỏ hàng và chuyển sang `/orders/:id?status=PAID`.
   - **Nhánh B – Thanh toán VietQR (PayOS) / Ví MoMo**:
     - `Next.js UI` gọi `POST /api/payments/create-payos-link` hoặc `POST /api/payments/momo-payment` kèm Bearer JWT và `orderId`.
     - `NestJS API` kiểm tra `assertOrderAccess()`, gọi PayOS SDK / MoMo API (MoMo có `AbortController` timeout 10 giây):
       - **Nhánh E5 (Timeout MoMo quá 10s)**: Trả `504 Gateway Timeout`, đơn giữ nguyên `PENDING` để khách thử lại.
       - **Nhánh E4 (Cổng thanh toán lỗi / từ chối)**: Trả `400 Bad Request`, UI báo lỗi và giữ phiên `/checkout` để thử lại hoặc đổi phương thức.
       - **Nhánh thành công**: Trả `checkoutUrl` / `payUrl` $\rightarrow$ UI redirect sang cổng PayOS/MoMo (hoặc mở Modal QR + polling `GET /api/orders/:id` mỗi 2.5 giây cho MoMo).
2. **Xác nhận bất đồng bộ & cập nhật `PAID` nguyên tử**:
   - Nếu khách hủy/hết hạn trên cổng PayOS, PayOS redirect về `/cart?status=cancelled` $\rightarrow$ UI gọi `PATCH /api/orders/:id/cancel` hoàn trả tồn kho và khôi phục giỏ hàng.
   - Khi khách chuyển tiền thành công:
     - **Webhook / IPN**: PayOS gọi `POST /api/payments/payos-webhook` (xác thực qua `payOS.webhooks.verify`) hoặc MoMo gọi `POST /api/payments/momo-ipn` (xác thực chữ ký `HMAC-SHA256` bằng `crypto.timingSafeEqual`).
     - **Verify / Polling chủ động**: Khi redirect về `/orders/:id`, UI gọi `POST /api/payments/payos-verify` (và polling mỗi 3 giây nếu đơn còn `PENDING`).
     - Cả hai luồng đều đi qua `markOrderAsPaid()` trong `prisma.$transaction`: dùng `tx.order.updateMany({ where: { id, status: { in: [PENDING, PAYMENT_FAILED] } } })` để chống race condition, lưu `Payment (SUCCESS)`, cộng `User.loyaltyPoints += floor(total / 10000)` và ghi log `LoyaltyTransaction (EARN)`.
     - UI gọi `clearActiveCart()` + `clearCheckoutItems()` và hiển thị màn hình *"Đặt hàng thành công!"* (`PAID`).

---

## 5. Bảng đối chiếu Tiêu chí chấp nhận (Acceptance Criteria Mapping)

| Mã AC | Tiêu chí kỹ thuật trong sơ đồ | Kết quả kiểm chứng trên Sequence Diagram |
| :--- | :--- | :--- |
| **AC-INT-01** | Tạo đơn trong Atomic Transaction | Thể hiện qua `BEGIN prisma.$transaction` $\rightarrow$ trừ `Ingredient.stock` & tăng `Product.version` $\rightarrow$ `INSERT Order (PENDING)` $\rightarrow$ `COMMIT`. |
| **AC-INT-02** | Chống bán âm kho (Optimistic Lock) | Thể hiện qua nhánh thiếu nguyên liệu / xung đột `version` (retry tối đa 3 lần) $\rightarrow$ `ROLLBACK` $\rightarrow$ `400 / 409 Conflict`. |
| **AC-INT-03** | Chống trừ tiền & duyệt đơn trùng lặp | Hai lớp: kiểm tra `idempotencyKey` trong `POST /api/payments` (đơn 0đ/mock) và `tx.order.updateMany` kèm điều kiện trạng thái trong `markOrderAsPaid()` cho Webhook/Verify PayOS & MoMo. |
| **AC-INT-04** | Tích lũy điểm thưởng khi thanh toán | Thể hiện qua cập nhật `User.loyaltyPoints += floor(total / 10000)` và ghi `LoyaltyTransaction (EARN)` trong cùng transaction `markOrderAsPaid()`. |
| **AC-INT-05** | Hoàn trả tồn kho khi hủy / hết hạn 5 phút | Thể hiện qua luồng `PATCH /api/orders/:id/cancel` $\rightarrow$ `Order -> CANCELLED` & hoàn trả `Ingredient.stock`, đồng thời khôi phục giỏ hàng `/cart`. |
| **AC-E2E-01** | Phản hồi thông suốt cho người dùng | Toàn bộ nhánh thành công, lỗi xác thực (`401`), lỗi dữ liệu/tồn kho (`400/409`), timeout (`504`) và hủy giữ đơn đều có phản hồi rõ ràng về Next.js UI. |
