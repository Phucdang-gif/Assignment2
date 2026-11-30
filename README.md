# ☕ BrewLite - Ứng dụng đặt cà phê không dùng tiền mặt (Cashless Coffee Ordering)

> **BrewLite** là nền tảng đặt cà phê và thanh toán không tiền mặt hiện đại, giúp khách hàng trải nghiệm gọi đồ uống nhanh chóng, giảm thiểu thời gian chờ đợi tại quầy và quản lý đơn hàng liền mạch.
>
> ⚡ **Khởi chạy nhanh toàn bộ hệ thống bằng 1 lệnh duy nhất:**
> ```bash
> docker compose up --build
> ```
> *Tự động khởi tạo PostgreSQL 16, chạy Prisma migrations (`npx prisma migrate deploy`), nạp seed data mẫu idempotent (`node prisma/seed.js`), khởi chạy Backend NestJS (`http://localhost:3001`) và Frontend Next.js (`http://localhost:3000`).*

---

## 🌐 Thông tin Triển khai Production & Bàn giao (Task 5.4 Handover)

| Thành phần | Nền tảng / Địa chỉ | Ghi chú nghiệm thu |
| :--- | :--- | :--- |
| **Frontend Production (HTTPS)** | [https://assignment2-murex-gamma.vercel.app](https://assignment2-murex-gamma.vercel.app) | Next.js 16 (Mobile-First / PWA) triển khai trên Vercel Edge CDN |
| **Backend API Production (HTTPS)** | [https://assignment2-ugde.onrender.com](https://assignment2-ugde.onrender.com) | NestJS 12 Docker Container trên Render Cloud; kiểm chứng HTTP `200 OK` tại [CD Run `#43622804787`](https://github.com/Phucdang-gif/Assignment2/actions/runs/43622804787) (`v1.0.1`) |
| **Health Check & Menu API** | [https://assignment2-ugde.onrender.com/health](https://assignment2-ugde.onrender.com/health) (và `/api/health`)<br>[https://assignment2-ugde.onrender.com/api/products](https://assignment2-ugde.onrender.com/api/products) | Trả về `{"status":"ok","service":"BrewLite API","info":{"database":{"status":"up"}}}` (`503` khi DB mất kết nối) |
| **Database Production** | PostgreSQL 16 trên **Render Private Network** | Chỉ kết nối nội bộ qua Internal Database URL (`dpg-...-a`), **không public cổng `5432` ra Internet** |
| **Container Registry** | `ghcr.io/phucdang-gif/assignment2/brewlite-api:latest` | Đóng gói đa tầng (`apps/api/Dockerfile`), gắn tag theo Git SHA & Release Tag |
| **Phiên bản & Tài liệu Bàn giao** | Tag [`v1.0.1`](https://github.com/Phucdang-gif/Assignment2/releases/tag/v1.0.1) (Latest) · [`RELEASE_NOTES.md`](RELEASE_NOTES.md) | [`Sprint Review & Retrospective`](docs/delivery/sprint-review-retrospective.md) · [`Chi tiết Triển khai`](docs/deployment.md) |

---

## 📑 Mục lục

1. [Giới thiệu dự án](#-giới-thiệu-dự-án)
2. [Công nghệ sử dụng (Tech Stack)](#-công-nghệ-sử-dụng-tech-stack)
3. [Kiến trúc hệ thống (Architecture)](#-kiến-trúc-hệ-thống-architecture)
4. [Thiết kế & Khởi tạo Cơ sở dữ liệu (Database Setup)](#-thiết-kế--khởi-tạo-cơ-sở-dữ-liệu-database-setup)
5. [Khởi chạy với Docker Compose (Cách dùng chính)](#-khởi-chạy-nhanh-với-docker-compose-cách-dùng-chính---khuyên-dùng)
6. [Khởi chạy môi trường phát triển cục bộ (Tùy chọn)](#-khởi-chạy-môi-trường-phát-triển-cục-bộ-tùy-chọn---optional-local-development)
   - [Cấu hình thanh toán trực tuyến VietQR & MoMo (Ngrok)](apps/api/PAYMENT_SETUP.md)
7. [Danh sách API Endpoints](#-danh-sách-api-endpoints)
8. [Máy trạng thái đơn hàng (Order State Machine)](#-máy-trạng-thái-đơn-hàng-order-state-machine)
9. [Cấu trúc thư mục dự án (Monorepo)](#-cấu-trúc-thư-mục-dự-án-monorepo)
10. [Nghiệp vụ Backend Nâng cao (Task 10) & Kiểm thử tự động](#-nghiệp-vụ-backend-nâng-cao-task-10--kiểm-thử-tự-động)
11. [Hướng dẫn Build, Triển khai (Deploy) & Khôi phục sự cố (Rollback)](#-hướng-dẫn-build-triển-khai-deploy--khôi-phục-sự-cố-rollback-task-53--54)
12. [Phân hệ Barista / Quầy Pha Chế](#-phân-hệ-barista--quầy-pha-chế-tính-năng-mở-rộng-ngoài-mvp)
13. [Kịch bản Demo (End-to-End Flow)](#-kịch-bản-demo-end-to-end-flow)
14. [Thành viên nhóm phát triển & Phân công công việc](#-thành-viên-nhóm-phát-triển--phân-công-công-việc-contributors--task-assignment)

---

## 📖 Giới thiệu dự án

Trong nhịp sống hiện đại, việc xếp hàng chờ đợi gọi món và thanh toán tiền mặt tại quán cà phê gây mất nhiều thời gian cho khách hàng và tăng tải vận hành cho nhân viên. **BrewLite** được thiết kế nhằm giải quyết bài toán này với các tính năng cốt lõi:

- **Thực đơn trực quan**: Xem danh mục sản phẩm, tùy biến size (S, M, L) và toppings.
- **Thanh toán không tiền mặt an toàn**: Tích hợp thanh toán qua Ví điện tử (WALLET) và Thẻ (CARD) với cơ chế chống giao dịch trùng lặp (**Idempotency Key**).
- **Xác thực bảo mật**: Quản lý phiên làm việc bằng JSON Web Token (JWT) qua Passport.
- **Cơ chế dữ liệu nhất quán**: Hệ thống sử dụng khóa định danh BigInt, ORM Prisma và ràng buộc giao dịch cơ sở dữ liệu PostgreSQL.

---

## 🛠 Công nghệ sử dụng (Tech Stack)

| Tầng hệ thống | Công nghệ / Thư viện                                            | Mô tả                                                        |
| :------------ | :-------------------------------------------------------------- | :----------------------------------------------------------- |
| **Frontend**  | [Next.js 16](https://nextjs.org/) (App Router)                  | Framework React render phía server và client hiệu năng cao   |
|               | [React 19](https://react.dev/)                                  | Thư viện UI hiện đại                                         |
|               | [Tailwind CSS 4](https://tailwindcss.com/)                      | Styling giao diện linh hoạt, responsive                      |
|               | [Zustand](https://zustand-demo.pmnd.rs/)                        | Quản lý trạng thái giỏ hàng (Cart) và phiên đăng nhập (Auth) |
| **Backend**   | [NestJS 12](https://nestjs.com/)                                | Framework Node.js dạng module hướng đối tượng kiến trúc mở   |
|               | [TypeScript](https://www.typescriptlang.org/)                   | Ngôn ngữ tĩnh giúp hạn chế lỗi runtime                       |
|               | [Prisma ORM 5](https://www.prisma.io/)                          | Tương tác CSDL PostgreSQL với type-safety                    |
|               | [Passport & JWT](http://www.passportjs.org/)                    | Xác thực và phân quyền người dùng qua JSON Web Tokens        |
|               | [class-validator](https://github.com/typestack/class-validator) | Xác thực dữ liệu đầu vào (DTOs)                              |
|               | [bcrypt](https://github.com/kelektiv/node.bcrypt.js)            | Băm mật khẩu người dùng bảo mật                              |
| **Database**  | [PostgreSQL 16](https://www.postgresql.org/)                    | Cơ sở dữ liệu quan hệ mạnh mẽ, hỗ trợ giao dịch ACID         |
| **DevOps**    | [Docker](https://www.docker.com/) & Docker Compose              | Đóng gói và điều phối toàn bộ các dịch vụ                    |

---

## 🏛 Kiến trúc hệ thống (Architecture)

```mermaid
flowchart TD
    subgraph Client["Trình duyệt người dùng (Client)"]
        UI["Next.js Frontend (Port: 3000)\n- App Router\n- Zustand State\n- Tailwind CSS"]
    end

    subgraph Server["Hệ thống Backend (NestJS - Port: 3001)"]
        API["REST API Router (/api/...)"]
        Auth["Auth Module\n(JWT Guard + Passport)"]
        OrderMod["Orders Module"]
        PayMod["Payments Module\n(Idempotency Handler)"]
        ProdMod["Products & Toppings Module"]
        Prisma["Prisma ORM Client"]
    end

    subgraph DataStore["Cơ sở dữ liệu"]
        Postgres[("PostgreSQL 16 Database\n(Port: 5432)")]
    end

    UI -->|"HTTP / REST API (JWT Bearer)"| API
    API --> Auth
    API --> OrderMod
    API --> PayMod
    API --> ProdMod
    OrderMod --> Prisma
    PayMod --> Prisma
    ProdMod --> Prisma
    Prisma -->|"Prisma Engine / SQL Queries"| Postgres
```

---

## 🗄️ Thiết kế & Khởi tạo Cơ sở dữ liệu (Database Setup)

Phần cơ sở dữ liệu của dự án được xây dựng trên **PostgreSQL 16**, đồng bộ 100% giữa tài liệu đề bài môn Công nghệ Phần mềm, Prisma ORM và các script SQL khởi tạo.

### 1. Sơ đồ quan hệ thực thể (ERD)

```mermaid
erDiagram
    CATEGORY ||--o{ PRODUCT : "chứa"
    PRODUCT ||--|{ PRODUCTRECIPEITEM : "định mức"
    INGREDIENT ||--o{ PRODUCTRECIPEITEM : "nguyên liệu"
    USER ||--o{ ORDER : "đặt"
    USER ||--o{ LOYALTYTRANSACTION : "sở hữu"
    PROMOTION ||--o{ ORDER : "áp dụng"
    ORDER ||--|{ ORDERITEM : "gồm"
    PRODUCT ||--o{ ORDERITEM : "được đặt trong"
    TOPPING ||--o{ ORDERITEMTOPPING : "được thêm vào"
    ORDERITEM ||--o{ ORDERITEMTOPPING : "chọn topping"
    ORDER ||--o{ PAYMENT : "thanh toán bằng"
    ORDER ||--o| LOYALTYTRANSACTION : "tích điểm"

    CATEGORY {
        SERIAL id PK
        VARCHAR name UK
        TIMESTAMPTZ createdAt
        TIMESTAMPTZ updatedAt
    }

    USER {
        BIGSERIAL id PK
        VARCHAR fullName
        VARCHAR email UK
        VARCHAR phone UK
        VARCHAR passwordHash
        INTEGER loyaltyPoints
        ENUM role
        TIMESTAMPTZ createdAt
        TIMESTAMPTZ updatedAt
    }

    PRODUCT {
        BIGSERIAL id PK
        INTEGER categoryId FK
        VARCHAR name
        DECIMAL price
        VARCHAR imageUrl
        TEXT description
        INTEGER version
        ENUM status
        TIMESTAMPTZ createdAt
        TIMESTAMPTZ updatedAt
    }

    INGREDIENT {
        SERIAL id PK
        VARCHAR name
        VARCHAR unit
        INTEGER stock
        TIMESTAMPTZ createdAt
        TIMESTAMPTZ updatedAt
    }

    PRODUCTRECIPEITEM {
        SERIAL id PK
        BIGINT productId FK
        ENUM size
        INTEGER ingredientId FK
        INTEGER amount
        VARCHAR unit
        TIMESTAMPTZ createdAt
        TIMESTAMPTZ updatedAt
    }

    TOPPING {
        SERIAL id PK
        VARCHAR name UK
        INTEGER price
        BOOLEAN isAvailable
        TIMESTAMPTZ createdAt
    }

    PROMOTION {
        BIGSERIAL id PK
        VARCHAR code UK
        TEXT description
        ENUM discountType
        DECIMAL discountValue
        DECIMAL minOrderValue
        TIMESTAMPTZ startDate
        TIMESTAMPTZ endDate
        BOOLEAN isActive
        TIMESTAMPTZ createdAt
        TIMESTAMPTZ updatedAt
    }

    ORDER {
        BIGSERIAL id PK
        BIGINT userId FK
        BIGINT promotionId FK
        ENUM status
        DECIMAL subtotal
        DECIMAL discountAmount
        DECIMAL total
        TIMESTAMPTZ createdAt
        TIMESTAMPTZ updatedAt
    }

    ORDERITEM {
        BIGSERIAL id PK
        BIGINT orderId FK
        BIGINT productId FK
        ENUM size
        INTEGER qty
        DECIMAL unitPrice
        DECIMAL lineTotal
    }

    ORDERITEMTOPPING {
        BIGINT orderItemId PK,FK
        INTEGER toppingId PK,FK
        INTEGER priceAtTime
    }

    PAYMENT {
        BIGSERIAL id PK
        BIGINT orderId FK
        VARCHAR idempotencyKey UK
        DECIMAL amount
        ENUM method
        ENUM status
        VARCHAR transactionRef
        TIMESTAMPTZ createdAt
    }

    LOYALTYTRANSACTION {
        BIGSERIAL id PK
        BIGINT userId FK
        BIGINT orderId FK
        INTEGER points
        ENUM type
        INTEGER balanceAfter
        VARCHAR reason
        TIMESTAMPTZ createdAt
    }
```

### 2. Mô tả 12 bảng dữ liệu & Ràng buộc toàn vẹn

- **`Category`**: Quản lý danh mục đồ uống (Cà phê, Trà trái cây, Trà sữa, Đá xay & Khác).
- **`User`**: Quản lý người dùng, mật khẩu băm bcrypt, phân quyền (`role`: `customer`, `barista`, `admin`), điểm thưởng tích lũy (`loyaltyPoints >= 0`).
- **`Product`**: Sản phẩm menu, liên kết `categoryId`, giá bán (`DECIMAL`), mô tả (`description`), `version` (Optimistic Locking chống bán âm), trạng thái (`status`: `active`, `inactive`). Tồn kho thành phẩm được tính toán động theo nguyên liệu và công thức pha chế.
- **`Ingredient`**: Kho nguyên vật liệu thô (hạt cà phê, sữa đặc, sữa tươi, siro, ly giấy,...), lưu trữ tồn kho thực tế (`stock >= 0`).
- **`ProductRecipeItem`**: Công thức pha chế / định mức tiêu hao (BOM) cho từng kích cỡ (S, M, L), liên kết `productId` và `ingredientId`.
- **`Topping`**: Món thêm cho ly nước (`name`, `price`, `isAvailable`).
- **`Promotion`**: Quản lý chương trình khuyến mãi, mã ưu đãi (`code` UNIQUE), hình thức giảm giá (`PERCENTAGE`, `FIXED_AMOUNT`, `MEMBERSHIP_TIER`).
- **`Order`**: Đơn hàng với mã tự tăng `id`, liên kết `userId` và `promotionId`, trạng thái theo máy FSM 7 bước, `subtotal`, `discountAmount`, `total >= 0`.
- **`OrderItem`**: Chi tiết từng món trong đơn (`orderId` ON DELETE CASCADE, `productId`, `size`, `qty > 0`, `unitPrice >= 0`, `lineTotal >= 0`).
- **`OrderItemTopping`**: Snapshot giá topping tại thời điểm đặt đơn (`priceAtTime >= 0`).
- **`Payment`**: Giao dịch thanh toán không tiền mặt, khóa chống trùng lặp (`idempotencyKey` UNIQUE), số tiền (`amount >= 0`), phương thức (`WALLET`, `CARD`), trạng thái (`SUCCESS`, `FAILED`), `transactionRef`.
- **`LoyaltyTransaction`**: Lịch sử biến động điểm thưởng (`EARN`, `REDEEM`, `ADJUST`), liên kết `userId` và `orderId`, lưu trữ `balanceAfter >= 0`.

---

### 3. Tài khoản kiểm thử có sẵn (Seeded Accounts)

Hệ thống đi kèm dữ liệu mẫu được nạp sẵn 4 tài khoản để kiểm thử ngay:

- **Quản trị viên (Admin)**: `admin@brewlite.com` / Mật khẩu: `barista123` (Truy cập trang quản trị `/admin`; theo dõi đơn hàng ở chế độ chỉ xem)
- **Barista**: `barista@brewlite.com` / Mật khẩu: `barista123` (Truy cập giao diện pha chế tại `/barista`)
- **Khách hàng thân thiết**: `customer@brewlite.com` / Mật khẩu: `customer123` (Đã có 63 điểm loyalty - Hạng Vàng được giảm giá 10%)
- **Khách hàng mới**: `khachhang2@example.com` / Mật khẩu: `password123` (Đã có 20 điểm loyalty - Hạng Bạc được giảm giá 5%)

---

## 🚀 Khởi chạy nhanh với Docker Compose (Cách dùng CHÍNH - Khuyên dùng)

Đây là **phương thức sử dụng chính thức và tiện lợi nhất của dự án**. Bạn **hoàn toàn không cần cài đặt hay cấu hình PostgreSQL trên máy tính cá nhân**. Chỉ với **1 câu lệnh duy nhất**, toàn bộ hệ sinh thái (Database, Backend, Frontend) sẽ được khởi chạy và nạp dữ liệu mẫu tự động từ con số 0:

```bash
docker compose up --build
```

### Quá trình khởi động tự động gồm:

1. **Dịch vụ `db`**: Khởi chạy PostgreSQL 16 Alpine, cấu hình volume lưu trữ bền vững `pgdata` và kiểm tra sức khỏe (`healthcheck`).
2. **Dịch vụ `api` (`apps/api`)**: Chờ database sẵn sàng ➔ tự động áp dụng migration chuẩn (`npx prisma migrate deploy`) ➔ tự động chạy `node prisma/seed.js` (cơ chế *idempotent*, chỉ nạp khi CSDL còn trống dữ liệu từ file [`brewlite_seed_data.sql`](apps/api/prisma/database%20local/brewlite_seed_data.sql)) ➔ khởi chạy máy chủ NestJS tại cổng `3001`.
3. **Dịch vụ `web` (`apps/web`)**: Build mã nguồn Next.js đa tầng (multi-stage) ➔ phục vụ ứng dụng tại cổng `3000`.

### Truy cập các dịch vụ:

- 🌐 **Web App (`apps/web`)**: [http://localhost:3000](http://localhost:3000)
- 🔌 **API Service (`apps/api`)**: [http://localhost:3001](http://localhost:3001)
- 🩺 **Health Check (`GET /health`)**: [http://localhost:3001/health](http://localhost:3001/health)
- 🗄️ **PostgreSQL Port**: `localhost:5433` (map từ `5432` của container)

### Dừng hệ thống & Reset dữ liệu:

```bash
# Dừng container nhưng giữ nguyên dữ liệu
docker compose down

# Dừng và xóa sạch volume để khởi tạo lại database mới hoàn toàn
docker compose down -v
```

---

## 💻 Khởi chạy môi trường phát triển cục bộ (Tùy chọn - Optional Local Development)

Phương thức này là **tùy chọn (optional)** dành cho trường hợp bạn muốn chạy trực tiếp mã nguồn trên máy và sử dụng máy chủ PostgreSQL cục bộ mà không thông qua Docker:

### Yêu cầu tiên quyết:

- **Node.js**: >= 20.x (khuyến nghị Node.js 24 LTS đồng nhất với CI/Docker)
- **npm**: >= 10.x
- **PostgreSQL**: Đã cài đặt và đang chạy dịch vụ cục bộ trên máy (mặc định cổng `5432`, hoặc `5433` nếu dùng container DB).

### Bước 1: Chuẩn bị biến môi trường

Tạo file `.env` tại thư mục gốc và `apps/api/.env` từ mẫu có sẵn:

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
```

Cấu hình tối thiểu cho môi trường local trong `apps/api/.env`:

```env
# Database URL kết nối vào PostgreSQL local
DATABASE_URL="postgresql://brewlite:brewlite123@localhost:5433/brewlite?schema=public"

# Auth Secret
JWT_SECRET="brewlite-super-secret-key-change-in-production"

# Ports & URLs
PORT=3001
FRONTEND_URL="http://localhost:3000"
NEXT_PUBLIC_API_URL="http://localhost:3001"
```

### Bước 2: Khởi tạo Cơ sở dữ liệu (Prisma Migrate + Seed)

**Cách 1 (Khuyên dùng - Dùng Prisma Migrations):** Chạy tại thư mục `apps/api`:

```bash
cd apps/api
npm install
npx prisma generate
npx prisma migrate deploy
node prisma/seed.js
```

**Cách 2 (Nạp trực tiếp bằng SQL qua `psql` / pgAdmin / DBeaver):** Thực thi tuần tự 2 file trong `apps/api/prisma/database local/`:

```bash
# 1. Tạo cấu trúc bảng, enums và ràng buộc
psql -U brewlite -d brewlite -f "apps/api/prisma/database local/brewlite_schema.sql"

# 2. Nạp dữ liệu mẫu (12 món, 3 tài khoản, toppings, nguyên liệu & công thức)
psql -U brewlite -d brewlite -f "apps/api/prisma/database local/brewlite_seed_data.sql"
```

### Bước 3: Khởi chạy Backend (NestJS)

```bash
cd apps/api
npm run start:dev
```

Backend sẽ lắng nghe tại: `http://localhost:3001` (Health check: `http://localhost:3001/health`).

### Bước 4: Khởi chạy Frontend (Next.js)

Mở một cửa sổ terminal mới:

```bash
cd apps/web
npm install

# Khởi chạy giao diện phát triển
npm run dev
```

Frontend sẽ lắng nghe tại: `http://localhost:3000`.

### Bước 5: Các lệnh quản lý & Cập nhật Cơ sở dữ liệu (Database Management)

Dưới đây là các câu lệnh hữu ích khi làm việc với Database (chạy trong thư mục `apps/api`):

| Mục đích                         | Câu lệnh                                                    | Khi nào sử dụng?                                                                                |
| :------------------------------- | :---------------------------------------------------------- | :---------------------------------------------------------------------------------------------- |
| **Nạp dữ liệu mẫu**              | `node prisma/seed.js`                                       | Tự động đọc và nạp 12 món đồ uống, topping và tài khoản từ file SQL (chỉ nạp khi DB trống hoặc khi đặt `RUN_SEED=true`). |
| **Áp dụng migration chuẩn**      | `npx prisma migrate deploy`                                 | Đồng bộ tất cả phiên bản migration trong `prisma/migrations/` vào CSDL.                         |
| **Xóa sạch & làm mới CSDL**      | `npx prisma migrate reset`<br>`node prisma/seed.js`         | Khi muốn xóa toàn bộ đơn hàng test và đưa CSDL local về trạng thái sạch ban đầu.                |
| **Xem & chỉnh sửa dữ liệu (UI)** | `npx prisma studio`                                         | Mở giao diện Web quản trị dữ liệu trực quan tại [http://localhost:5555](http://localhost:5555). |
| **Tạo migration cho schema mới** | `npx prisma migrate dev --name <ten_thay_doi>`              | Sau khi chỉnh sửa `prisma/schema.prisma` (thêm cột, thêm bảng, đổi kiểu).                       |

### 5. Cấu hình cổng thanh toán trực tuyến (VietQR PayOS & MoMo qua Ngrok)

Hệ thống tích hợp cổng thanh toán thực tế thông qua **VietQR (PayOS)** và **Ví điện tử MoMo**. Do các nhà cung cấp cổng thanh toán cần gửi phản hồi xác nhận (Webhook IPN) từ Internet về máy chủ cục bộ (`localhost:3001`), cần thiết lập đường hầm Ngrok.

> 📖 **Xem hướng dẫn chi tiết từng bước:**  
> 👉 **[Tài liệu cấu hình thanh toán PayOS & MoMo (apps/api/PAYMENT_SETUP.md)](apps/api/PAYMENT_SETUP.md)**  
> _(Bao gồm: Cài đặt Ngrok, lấy Token, gắn Webhook URL trên PayOS, biến môi trường `.env` và quy trình mở 3 Terminal để test)_.

---

## 📡 Danh sách API Endpoints

Tất cả các route của ứng dụng đều sử dụng tiền tố chuẩn `/api/` (hoặc `/users`).

### 1. Xác thực & Tài khoản (`/api/auth`)

| Phương thức | Đường dẫn            |   Xác thực   | Mô tả chức năng                                        |
| :---------- | :------------------- | :----------: | :----------------------------------------------------- |
| `POST`      | `/api/auth/register` |    Không     | Đăng ký tài khoản người dùng mới (`email`, `password`) |
| `POST`      | `/api/auth/login`    |    Không     | Đăng nhập hệ thống, trả về JWT access token            |
| `GET`       | `/api/auth/me`       | Bearer Token | Kiểm tra thông tin người dùng đang đăng nhập           |

### 2. Danh mục, Thực đơn & Sản phẩm (`/api/categories`, `/api/products`, `/health`)

| Phương thức | Đường dẫn               | Xác thực | Mô tả chức năng                                       |
| :---------- | :---------------------- | :------: | :---------------------------------------------------- |
| `GET`       | `/health`, `/api/health`|  Không   | Kiểm tra sức khỏe API & PostgreSQL (`200` / `503`)    |
| `GET`       | `/api/categories`       |  Không   | Lấy danh sách danh mục đồ uống                        |
| `GET`       | `/api/products`         |  Không   | Lấy danh sách toàn bộ món nước kèm tồn kho động       |
| `GET`       | `/api/products/:id`     |  Không   | Tra cứu thông tin chi tiết một sản phẩm và `sizeStock`|
| `GET`       | `/api/products/admin/all`| Admin   | Danh sách toàn bộ món (gồm `inactive`) cho Admin      |
| `POST`      | `/api/products`         |  Admin   | Thêm món mới vào thực đơn                             |
| `PATCH`     | `/api/products/:id`     |  Admin   | Cập nhật thông tin/giá/trạng thái sản phẩm            |
| `DELETE`    | `/api/products/:id`     |  Admin   | Xóa sản phẩm khỏi menu                                |

### 3. Toppings (`/api/toppings`)

| Phương thức | Đường dẫn               | Xác thực | Mô tả chức năng                       |
| :---------- | :---------------------- | :------: | :------------------------------------ |
| `GET`       | `/api/toppings`         |  Không   | Lấy danh sách topping khả dụng        |
| `GET`       | `/api/toppings/admin/all`| Admin   | Lấy toàn bộ topping cho Admin         |
| `GET`       | `/api/toppings/:id`     |  Không   | Lấy chi tiết topping theo ID          |
| `POST`      | `/api/toppings`         |  Admin   | Tạo topping mới                       |
| `PATCH`     | `/api/toppings/:id`     |  Admin   | Chỉnh sửa thông tin/bật tắt topping   |
| `DELETE`    | `/api/toppings/:id`     |  Admin   | Xóa topping                           |

### 4. Đơn hàng & Quầy Pha Chế (`/api/orders`)

| Phương thức | Đường dẫn                                      |   Xác thực   | Mô tả chức năng                                                             |
| :---------- | :--------------------------------------------- | :----------: | :-------------------------------------------------------------------------- |
| `GET`       | `/api/orders/statuses`                         |    Không     | Lấy danh sách trạng thái hợp lệ của đơn hàng                                |
| `GET`       | `/api/orders/voucher/:code?subtotal=...`       |    Không     | Kiểm tra hợp lệ và tính số tiền giảm của mã Voucher                         |
| `POST`      | `/api/orders`                                  | Bearer Token | Khởi tạo đơn hàng mới từ giỏ hàng (`PENDING`), trừ kho nguyên liệu + OCC    |
| `GET`       | `/api/orders`, `/api/orders/me`                | Bearer Token | Lấy danh sách lịch sử đơn hàng của khách hàng đang đăng nhập                |
| `GET`       | `/api/orders/:id`                              | Bearer Token | Xem chi tiết tiến độ một đơn hàng (chủ đơn / nhân viên)                     |
| `PATCH`     | `/api/orders/:id/cancel`                       | Bearer Token | Hủy đơn hàng & hoàn trả tồn kho nguyên liệu (thu hồi điểm nếu đã `PAID`)    |
| `PATCH`     | `/api/orders/:id/retry`                        | Bearer Token | Chuyển đơn `PAYMENT_FAILED` về `PENDING` để thanh toán lại                  |
| `GET`       | `/api/orders/barista/queue`                    | Bearer Token | Hàng đợi đơn hàng cho màn hình pha chế Barista KDS                          |
| `PATCH`     | `/api/orders/:id/status`                       |   Barista    | Cập nhật trạng thái đơn hàng theo máy trạng thái FSM                        |
| `PATCH`     | `/api/orders/barista/:id/{prepare,ready,complete}` | Barista  | Các nút chuyển nhanh `PAID` ➔ `PREPARING` ➔ `READY` ➔ `COMPLETED`           |
| `GET`       | `/api/orders/admin/all`                        |    Admin     | Giám sát danh sách toàn bộ đơn hàng hệ thống (chế độ chỉ xem)               |

### 5. Thanh toán (`/api/payments`)

| Phương thức | Đường dẫn                      |   Xác thực   | Mô tả chức năng                                                      |
| :---------- | :----------------------------- | :----------: | :------------------------------------------------------------------- |
| `POST`      | `/api/payments`                | Bearer Token | Thanh toán mô phỏng (môi trường test / đơn `0đ`) kèm `idempotencyKey`|
| `POST`      | `/api/payments/create-payos-link` | Bearer Token | Tạo liên kết & mã VietQR qua PayOS SDK                            |
| `POST`      | `/api/payments/payos-verify`   | Bearer Token | Đối soát trạng thái giao dịch PayOS & đồng bộ `PAID`                 |
| `POST`      | `/api/payments/payos-webhook`  |  Chữ ký PayOS| Webhook bất đồng bộ từ PayOS xác nhận thanh toán                     |
| `POST`      | `/api/payments/momo-payment`   | Bearer Token | Khởi tạo giao dịch thanh toán Ví MoMo Sandbox (timeout 10s)          |
| `POST`      | `/api/payments/momo-ipn`       | HMAC-SHA256  | IPN Webhook bất đồng bộ từ MoMo Sandbox                              |
| `GET`       | `/api/payments/status/:orderId`| Bearer Token | Tra cứu nhanh trạng thái thanh toán của đơn hàng                     |
| `GET`       | `/api/payments/order/:orderId` | Bearer Token | Tra cứu lịch sử giao dịch thanh toán của đơn hàng                    |

### 6. Quản lý người dùng (`/api/users`, `/users`)

| Phương thức | Đường dẫn             | Xác thực | Mô tả chức năng                             |
| :---------- | :-------------------- | :------: | :------------------------------------------ |
| `GET`       | `/api/users`          |  Admin   | Lấy danh sách tài khoản (hỗ trợ phân trang) |
| `POST`      | `/api/users`          |  Admin   | Tạo tài khoản mới                           |
| `GET`       | `/api/users/:id`      |  Admin   | Lấy chi tiết tài khoản theo ID              |
| `PATCH`     | `/api/users/:id`      |  Admin   | Cập nhật thông tin / phân quyền người dùng  |
| `DELETE`    | `/api/users/:id`      |  Admin   | Xóa tài khoản người dùng                    |

---

## 🔄 Máy trạng thái đơn hàng (Order State Machine)

Trạng thái của mỗi đơn hàng tuân theo quy trình nghiêm ngặt, đảm bảo tính toàn vẹn dữ liệu:

```mermaid
stateDiagram-v2
    [*] --> PENDING: Khách tạo đơn hàng (POST /api/orders)

    PENDING --> PAID: Thanh toán thành công (POST /api/payments)
    PENDING --> PAYMENT_FAILED: Thanh toán lỗi / Hết hạn
    PENDING --> CANCELLED: Khách hủy đơn

    PAID --> PREPARING: Barista xác nhận & bắt đầu pha chế
    PREPARING --> READY: Đồ uống hoàn tất tại quầy
    READY --> COMPLETED: Khách nhận món thành công

    PAYMENT_FAILED --> [*]
    CANCELLED --> [*]
    COMPLETED --> [*]
```

### Diễn giải các trạng thái:

- `PENDING`: Đơn hàng vừa được tạo từ giỏ hàng, chờ khách hàng hoàn tất thanh toán.
- `PAID`: Đơn hàng đã nhận tiền thành công qua giao dịch `Payment` được bảo vệ bởi khóa định danh chống trùng lặp.
- `PREPARING`: Nhân viên quầy bar tiếp nhận và thực hiện pha chế đồ uống.
- `READY`: Đồ uống đã sẵn sàng tại quầy nhận món, thông báo tới khách hàng.
- `COMPLETED`: Khách hàng đã nhận đồ uống và đơn hàng kết thúc chu trình.
- `PAYMENT_FAILED`: Giao dịch bị từ chối do lỗi thẻ hoặc ví không hợp lệ.
- `CANCELLED`: Đơn hàng bị hủy hợp lệ trước khi tiến hành pha chế.

---

## 📂 Cấu trúc thư mục dự án (Monorepo)

Dự án được cấu trúc theo mô hình **Monorepo** chuẩn hóa theo đúng yêu cầu đặc tả của Assignment 2 (Mục 9 - Cấu trúc repository):

```text
brewlite/
├── apps/
│   ├── web/                    # Phân hệ Frontend (Next.js 16 mobile-first/PWA, React 19, Tailwind CSS)
│   │   ├── app/                # Next.js App Router (Menu, Product, Cart, Checkout, Auth, Orders, Barista)
│   │   ├── components/         # Các UI components tái sử dụng (Header, Footer, MobileBottomNav, AuthNav, Icons)
│   │   ├── hooks/              # Custom React hooks (useProducts, useProductDetail, useToppings, useCheckoutTimer...)
│   │   ├── lib/                # Tiện ích dùng chung (uuid.ts...)
│   │   ├── services/           # Tầng giao tiếp REST API Backend (api.ts, productService...)
│   │   ├── store/              # Quản lý State toàn cục bằng Zustand (cartStore, authStore)
│   │   ├── types/              # Định nghĩa TypeScript interfaces & data types
│   │   ├── public/             # Tài nguyên tĩnh & PWA (manifest.json, sw.js, hero banners, icons)
│   │   ├── __tests__/          # Frontend unit tests (frontend.unit.test.mjs cho cartStore, authStore, helpers)
│   │   └── Dockerfile          # Multi-stage Docker build phục vụ Next.js tại cổng 3000
│   │
│   └── api/                    # Phân hệ Backend (NestJS 12, TypeScript, Prisma ORM, PostgreSQL)
│       ├── src/                # Mã nguồn nghiệp vụ chia theo Domain/Module
│       │   ├── auth/           # Module xác thực JWT, Password Hashing & Guard phân quyền
│       │   ├── categories/     # Module danh mục sản phẩm đồ uống
│       │   ├── products/       # Module thực đơn đồ uống & Optimistic Locking tồn kho
│       │   ├── toppings/       # Module quản lý toppings kèm theo
│       │   ├── orders/         # Module xử lý đơn hàng & State Machine
│       │   ├── payments/       # Module thanh toán (Mock / VietQR PayOS / MoMo) & cơ chế Idempotency Key
│       │   ├── users/          # Module người dùng, phân quyền Role & tích điểm Loyalty
│       │   ├── prisma/         # Prisma Database Service kết nối PostgreSQL
│       │   ├── app.module.ts   # Root Module kết nối toàn bộ hệ thống
│       │   └── main.ts         # Khởi chạy NestJS (0.0.0.0:3001, CORS, Validation Pipe)
│       ├── prisma/             # Cấu hình ORM Prisma & Cơ sở dữ liệu
│       │   ├── schema.prisma   # Mô hình dữ liệu PostgreSQL Schema & Enums
│       │   ├── seed.js         # Kịch bản nạp dữ liệu mẫu tự động (idempotent)
│       │   ├── database local/ # File SQL khởi tạo schema và seed data cục bộ
│       │   └── migrations/     # Lịch sử các phiên bản migration cơ sở dữ liệu
│       ├── test/               # Unit tests & Integration/E2E tests (app.e2e-spec.ts, orders-payments.e2e-spec.ts)
│       ├── .env.example        # Mẫu biến môi trường Backend (PayOS/MoMo tùy chọn đã chú thích sẵn)
│       ├── PAYMENT_SETUP.md    # Hướng dẫn chi tiết cấu hình thanh toán VietQR & MoMo
│       └── Dockerfile          # Multi-stage Docker build phục vụ NestJS tại cổng 3001
│
├── docs/                       # Tài liệu kiểm soát phiên bản (Task 1 - 5 & Quản trị dự án)
│   ├── requirements/           # Task 1: SRS, Context & Scope, Use Case Specs (.md & .pdf)
│   ├── diagrams/               # Task 2 & 3.2: Activity, Sequence, Class, C4 & Deployment Diagrams (.puml & .svg)
│   ├── architecture/           # Task 3.1: Kiến trúc hệ thống (C4) & Các tệp ADR (001 - 006)
│   ├── demo/                   # Task 5.4: Video demo End-to-End 6 bước (BrewLite-Live-Demo-Runbook.mp4)
│   ├── delivery/               # Tài liệu quy trình nhóm, kiểm thử & minh chứng bàn giao
│   │   ├── screenshots/        # Task 4.4: Ảnh minh chứng CI Pipeline (PR Pass & PR Fail)
│   │   ├── ci-evidence.md      # Task 4.4: Báo cáo minh chứng CI & Branch Protection
│   │   ├── conventions.md      # Task 4.1: Quy ước nhánh, Conventional Commits & Definition of Done
│   │   ├── team-workflow.md    # Quy trình phối hợp Git Feature Branch & PR Review
│   │   ├── api-testing-guide.md# Hướng dẫn kiểm thử API
│   │   ├── BrewLite API Collection/ # Collection YAML kiểm thử API (Postman / Bruno)
│   │   └── sprint-review-retrospective.md  # Task 5.4: Sprint Review & Retrospective + Demo Runbook
│   ├── traceability-matrix.md  # Mục 8: Ma trận truy vết yêu cầu (FR/NFR ➔ Diagram ➔ Code ➔ Test)
│   ├── deployment.md           # Task 3.2 & 5.4: Kiến trúc triển khai Production & Handover Checklist
│   └── README.md               # Bản đồ tổng hợp tài liệu dự án
│
├── tests/                      # Tầng kiểm thử E2E luồng đặt món (ordering-flow.e2e.test.mjs)
├── scripts/                    # Script tiện ích khởi tạo backlog/issues GitHub
├── .github/                    # Quy trình tự động hóa CI/CD & Quản trị mã nguồn
│   ├── workflows/ci.yml        # Task 4.4: Pipeline CI (Install ➔ Lint ➔ Test ➔ Build)
│   ├── workflows/cd.yml        # Task 5.3: Pipeline CD (Quality Gate ➔ GHCR ➔ Render Deploy ➔ Smoke Test)
│   ├── ISSUE_TEMPLATE/         # Biểu mẫu User Story / Backlog Issue
│   └── pull_request_template.md# Mẫu PR tiêu chuẩn tích hợp checklist Definition of Done (DoD)
│
├── docker-compose.yml          # Điều phối 3 dịch vụ (db, apps/api, apps/web) chỉ với 1 câu lệnh
├── .env.example                # File mẫu các biến môi trường cấu hình hệ thống
├── RELEASE_NOTES.md            # Task 5.4: Ghi chú phát hành phiên bản (v1.0.1 / v1.0.0) & hướng dẫn Rollback
└── README.md                   # Tài liệu hướng dẫn sử dụng, cài đặt, vận hành và bàn giao sản phẩm
```

---

## 🧪 Nghiệp vụ Backend Nâng cao (Task 10) & Kiểm thử tự động

Hệ thống đã triển khai đầy đủ 4 tiêu chí cốt lõi của Task 10 theo đúng đặc tả:

1. **Order State Machine (Máy trạng thái đơn hàng)**:
   - Quản lý quá trình chuyển trạng thái qua `OrdersService.assertTransition()`.
   - Luồng chính: `PENDING` ➔ `PAID` ➔ `PREPARING` ➔ `READY` ➔ `COMPLETED`.
   - Các nhánh ngoại lệ: `PAYMENT_FAILED` (cho phép thử lại `PENDING`), `CANCELLED` (hủy đơn và hoàn tồn kho).
   - Tự động ném `BadRequestException` khi phát hiện các bước nhảy cóc không hợp lệ (ví dụ: `PENDING` nhảy thẳng lên `COMPLETED` hay `CANCELLED` ➔ `PAID`).

2. **Thanh toán Idempotent (Idempotency Key)**:
   - Endpoint `POST /api/payments` nhận `idempotencyKey` duy nhất.
   - Khi client gửi lại cùng một key (do retry mạng hoặc nhấn 2 lần), backend tự động nhận diện bản ghi thanh toán đã tồn tại và trả về kết quả trước đó với cờ `idempotent: true`, tuyệt đối không trừ tiền 2 lần hoặc tạo trùng giao dịch.

3. **Kiểm soát tồn kho đồng thời (Concurrency Inventory Control & Optimistic Locking)**:
   - Sử dụng Prisma Transaction kết hợp **Optimistic Locking** qua trường `version` và điều kiện `stock: { gte: item.qty }`.
   - Khi nhiều khách đặt mua sản phẩm cùng lúc, giao dịch sau có `version` không khớp sẽ bị chặn và ném `ConflictException` (409) hoặc `BadRequestException` (khi hết tồn kho), đảm bảo không bao giờ bán vượt quá số lượng hàng có sẵn.

4. **Giảm giá theo điểm tích lũy (Loyalty Points Discount) & Tích điểm thưởng**:
   - Tự động áp dụng giảm giá theo hạng điểm tích lũy (`loyaltyPoints`) của khách hàng:
     - **Hạng Đồng** (< 20 điểm): 0% giảm giá
     - **Hạng Bạc** (20 - 49 điểm): Tự động giảm **5%**
     - **Hạng Vàng** (50 - 99 điểm): Tự động giảm **10%**
     - **Hạng Kim Cương** (>= 100 điểm): Tự động giảm **15%**
   - Điểm tích lũy không bị trừ khi giảm giá, giúp khách hàng duy trì và thăng hạng.
   - Khi đơn chuyển sang `PAID`, hệ thống tự động tích lũy thêm điểm thưởng theo tỷ lệ 1 điểm / 10.000đ vào tài khoản khách hàng.

### 🏃 Chạy kiểm thử tự động (Unit, Integration & E2E Tests - Task 5.2)

Hệ thống bao phủ đầy đủ 3 tầng kiểm thử (Unit Test, Integration Test và End-to-End Test):

```bash
# 1. Chạy toàn bộ Unit Tests tại Backend (120 test cases qua 11 suites)
cd apps/api
npm test

# 2. Chạy Integration Tests (tạo đơn / thanh toán với PostgreSQL thật) & API E2E Tests
cd apps/api
npm run test:e2e

# 3. Chạy End-to-End Flow Test (8 bước từ /health -> Menu -> Order -> Payment -> Barista)
cd apps/web
npm test

# 4. Chạy kiểm tra Lint cho cả Backend & Frontend
cd apps/api && npm run lint
cd apps/web && npm run lint
```

---

## 📦 Hướng dẫn Build, Triển khai (Deploy) & Khôi phục sự cố (Rollback) (Task 5.3 & 5.4)

### 1. Hướng dẫn Build (Local & Docker Image)

```bash
# Build Backend NestJS (ra thư mục apps/api/dist/)
cd apps/api
npm ci
npx prisma generate
npm run build

# Build Frontend Next.js (ra thư mục apps/web/.next/)
cd apps/web
npm ci
NEXT_PUBLIC_API_URL=http://localhost:3001 npm run build

# Hoặc build toàn bộ Docker images qua Docker Compose
docker compose build
```

### 2. Hướng dẫn Triển khai Production (Continuous Delivery)

Hệ thống triển khai tự động qua GitHub Actions ([`.github/workflows/cd.yml`](.github/workflows/cd.yml)) mỗi khi merge vào `main`, đẩy Git tag `v*.*.*`, hoặc kích hoạt thủ công (`workflow_dispatch`):

1. **Chặng 1 – Quality Gate**: Chạy `oxlint`, `npx prisma migrate deploy`, `node prisma/seed.js`, `npm test` (120 unit tests), `npm run test:e2e`, `npm run build` trên `apps/api`; chạy `eslint`, `npm test` và `next build` (với `NEXT_PUBLIC_API_URL`) trên `apps/web`.
2. **Chặng 2 – Đóng gói & Đẩy Docker Image**: Build `apps/api/Dockerfile` (Node 24 Alpine multi-stage) và đẩy lên GitHub Container Registry (`ghcr.io/phucdang-gif/assignment2/brewlite-api:<sha|tag|latest>`).
3. **Chặng 3 – Kích hoạt Deploy lên Cloud**:
   - **Backend (`apps/api`)**: Triển khai trên **Render Cloud** qua `RENDER_API_KEY` + `RENDER_SERVICE_ID` hoặc `RENDER_DEPLOY_HOOK`. Container tự động chạy `npx prisma migrate deploy && node dist/main.js` (tuyệt đối không dùng `db push` hay tự re-seed đè dữ liệu production).
   - **Database**: **PostgreSQL 16** trên **Render Private Network** gắn Persistent Disk, chỉ cho phép kết nối nội bộ qua `DATABASE_URL` dạng Internal URL (không mở public Internet).
   - **Frontend (`apps/web`)**: Tự động deploy từ nhánh `main` qua **Vercel Git Integration** với `NEXT_PUBLIC_API_URL` trỏ tới API Render HTTPS.
4. **Chặng 4 – Smoke Test Hậu Triển khai**: Tự động gọi `<PRODUCTION_API_URL>/health` (retry tối đa 6 lần x 15s) và `<PRODUCTION_API_URL>/api/products` để xác nhận API + Database kết nối thành công `200 OK`.

> 🔐 **Quản lý Secrets**: Không lưu key hay mật khẩu trong repository. Toàn bộ biến bí mật (`PRODUCTION_API_URL`, `RENDER_DEPLOY_HOOK`, `RENDER_API_KEY`, `RENDER_SERVICE_ID`, `PRODUCTION_WEB_URL` trên GitHub Actions; `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`, `FRONTEND_URL`, `PAYOS_*` trên Render) được quản lý qua Secret Manager của nền tảng.

### 3. Quy trình Khôi phục sự cố (Rollback Procedure)

Khi phiên bản mới gặp lỗi lúc Smoke Test hoặc phát sinh sự cố trên Production, thực hiện khôi phục theo 3 tầng (chi tiết xem thêm tại [`docs/deployment.md`](docs/deployment.md#7-quy-trình-khôi-phục-sự-cố--chiến-lược-rollback-yêu-cầu-7)):

1. **Tầng 1 – Tự động bảo vệ (Zero-Downtime trên Render)**: Nếu container mới không phản hồi `200 OK` tại `GET /health`, Render tự động giữ container phiên bản ổn định trước đó tiếp tục phục vụ lưu lượng.
2. **Tầng 2 – Tự động Rollback qua Pipeline CD**: Trong [`.github/workflows/cd.yml`](.github/workflows/cd.yml), nếu bước Smoke Test thất bại và đã cấu hình `RENDER_API_KEY` + `RENDER_SERVICE_ID`, pipeline tự động gọi `POST https://api.render.com/v1/services/${RENDER_SERVICE_ID}/rollback`.
3. **Tầng 3 – Rollback Thủ công (SOP)**:
   - **Backend (Render Dashboard)**: Chọn Web Service ➔ **Deploys** ➔ chọn bản *Live* ổn định gần nhất ➔ nhấn `...` ➔ **Rollback to this deploy**.
   - **Frontend (Vercel Dashboard)**: Chọn Project ➔ **Deployments** ➔ chọn bản Production ổn định trước đó ➔ **Promote to Production**.
   - **Mã nguồn & Release Tag (Git)**:
     ```bash
     # Tạo commit đảo ngược bản lỗi và phát hành tag vá lỗi mới
     git revert <commit-sha-loi> -m 1
     git tag v1.0.2
     git push origin main v1.0.2
     ```

---

## ☕ Phân hệ Barista / Quầy Pha Chế (Tính năng mở rộng ngoài MVP)

- **Mục đích**: Nhân viên quầy tiếp nhận đơn đã thanh toán và cập nhật tiến độ pha chế theo thời gian thực.
- **Đường dẫn giao diện**: [http://localhost:3000/barista](http://localhost:3000/barista)
- **Tài khoản kiểm thử có sẵn (Seeded Data)**:
  - **Tài khoản Barista**: `barista@brewlite.com` / `barista123`
  - **Tài khoản Khách hàng**: `customer@brewlite.com` / `customer123`

---

## 🎬 Kịch bản Demo (End-to-End Flow)

> 🎥 **Video Demo quay sẵn (MP4 – Full 6 bước)**: [`docs/demo/BrewLite-Live-Demo-Runbook.mp4`](docs/demo/BrewLite-Live-Demo-Runbook.mp4)  
> 📋 Kịch bản trình diễn trực tiếp chi tiết (Live Demo Runbook) và **Báo cáo Sprint Review & Sprint Retrospective** được lưu đầy đủ tại: [`docs/delivery/sprint-review-retrospective.md`](docs/delivery/sprint-review-retrospective.md).

1. **Khởi chạy ứng dụng**:
   Chạy lệnh `docker compose up --build` và chờ các dịch vụ hoạt động. Mở trình duyệt tại [http://localhost:3000](http://localhost:3000).
2. **Chọn món & Giỏ hàng (Khách vãng lai)**:
   Khách hàng có thể thoải mái xem menu, tùy chọn size/toppings và thêm vào giỏ hàng mà **không cần đăng nhập trước**.
3. **Thanh toán & Đăng nhập**:
   Tại trang Giỏ hàng / Checkout, khi bấm "Thanh toán", nếu chưa đăng nhập hệ thống sẽ yêu cầu đăng nhập. Giỏ hàng được giữ nguyên sau khi đăng nhập thành công.
4. **Ưu đãi thành viên theo loyaltyPoints & Thanh toán**:
   Tại màn hình Checkout, hệ thống tự động nhận diện hạng thành viên và số điểm tích lũy (`loyaltyPoints`) của khách hàng để áp dụng chiết khấu tự động (ví dụ tài khoản `customer@brewlite.com` có 63 điểm -> Hạng Vàng được giảm ngay 10%). Chọn phương thức Ví điện tử (VietQR / MoMo) và nhấn Thanh toán. Hệ thống sinh `idempotencyKey` và chuyển đơn sang `PAID` _(Lưu ý: Để test quét mã QR thực tế, cần cấu hình Ngrok theo [PAYMENT_SETUP.md](apps/api/PAYMENT_SETUP.md))_.
5. **Xác nhận & Điểm thưởng**:
   Chuyển hướng đến trang xác nhận `/orders/:id`, hiển thị mã đơn, trạng thái và điểm thưởng vừa được tích lũy.
6. **Barista nhận đơn & Pha chế**:
   Đăng nhập tài khoản `barista@brewlite.com` tại `/barista`, nhận đơn (`PAID` ➔ `PREPARING`), báo hoàn thành (`PREPARING` ➔ `READY`), và giao khách (`READY` ➔ `COMPLETED`).

---

## 👥 Thành viên nhóm phát triển & Phân công công việc (Contributors & Task Assignment)

Dự án được thực hiện bởi nhóm sinh viên Khoa Công nghệ Thông tin – Trường Đại học Sài Gòn (SGU) trong khuôn khổ đồ án **Công nghệ Phần mềm (Assignment 2)**:

| STT | Họ và tên | MSSV | Vai trò chính | Phân công phụ trách chi tiết (Assignment 2) |
| :-: | :--- | :---: | :--- | :--- |
| **1** | **Đặng Hoàng Phúc** | **3124410280** | **Backend / DevOps** | • **Task 4.1**: Thiết lập Monorepo, Docker Compose, Branch Strategy & Triển khai Cloud (Task 5.4)<br>• Xây dựng Catalog API (`products`, `categories`), Atomic Transaction đặt đơn (`FR-05`) |
| **2** | **Châu Chí Hải** | **3124410076** | **Backend Lead / QA** | • **Task 1–3**: Prisma Schema, Migrations & Seed SQL (`brewlite_seed_data.sql`)<br>• Tích hợp PayOS/MoMo, Barista State Machine, History & Loyalty API, CI Test Gate |
| **3** | **Võ Dương Thành Lê** | **3124410185** | **Fullstack / CI-CD** | • **Task 4.4 & 5.3**: Thiết lập GitHub Actions CI/CD Pipeline & GHCR/Render Deploy<br>• Zustand Cart Store, Checkout & Payment API (Idempotency Key) |
| **4** | **Trần Quang Duy** | **3124410051** | **Backend Security / Auth** | • **Task 5.1C**: Đăng ký, Đăng nhập `bcrypt` + JWT (`JwtAuthGuard`, `RolesGuard`, `ThrottlerGuard`)<br>• Phân quyền RBAC (`customer`, `barista`, `admin`) và kiểm thử bảo mật |
| **5** | **Thiều Đình Trung Hiếu** | **3124410099** | **Frontend Dev / UI-UX** | • Giao diện Chi tiết món (`/product/[id]`), Giỏ hàng (`/cart`), Barista KDS (`/barista`)<br>• Giao diện Admin Dashboard (`/admin`) với 6 tab quản lý |
| **6** | **Lê Quốc Việt** | **3124410405** | **Frontend Dev / Docs** | • **Task 1.3 & 2.2**: Đặc tả Use-case, Sequence Diagram & Tài liệu kiểm thử<br>• **Task 4.3**: Giao diện Menu mobile-first (`page.tsx` 3 trạng thái), UI Đăng nhập & Lịch sử đơn hàng |

---

### 📋 Quy ước Commit & Định nghĩa Hoàn thành (Conventions & Definition of Done)

Toàn bộ quy chuẩn phát triển phần mềm và quy trình làm việc của nhóm được quy định chi tiết tại:  
👉 **[Tài liệu Quy ước Phát triển & Definition of Done (docs/delivery/conventions.md)](docs/delivery/conventions.md)**  
👉 **[Hướng dẫn Quy trình Làm việc Nhóm & 6 bước thực hiện Task (docs/delivery/team-workflow.md)](docs/delivery/team-workflow.md)**

#### 1. Quy ước Commit (Conventional Commits):
Định dạng chuẩn: `<type>(<scope>): [<mã-task/FR>] <tiêu đề tóm tắt>`
* `feat`: Thêm tính năng mới (ví dụ: `feat(api): [FR-01] implement GET /products endpoint`)
* `fix`: Sửa lỗi (ví dụ: `fix(cart): [FR-03] fix price calculation when selecting toppings`)
* `docs`: Cập nhật tài liệu (ví dụ: `docs(srs): [TASK-4.2] add acceptance criteria`)
* `style`: Format code, chỉnh khoảng trắng (ví dụ: `style(web): format components with prettier`)
* `refactor`: Tái cấu trúc mã nguồn (ví dụ: `refactor(repo): [TASK-4.1] restructure to monorepo`)
* `test`: Thêm hoặc sửa test case (ví dụ: `test(orders): [FR-05] add optimistic locking unit tests`)
* `chore`: Cấu hình build, CI/CD (ví dụ: `chore(ci): [TASK-4.4] setup github actions pipeline`)

#### 2. Tiêu chí Definition of Done (DoD) để chuyển sang cột `Done` & Merge PR:
Một Task / User Story chỉ được chuyển sang cột **Done** trên board và merge vào nhánh chính khi đạt tất cả 6 tiêu chí:
1. **Chức năng (Functionality)**: Đáp ứng 100% Acceptance Criteria được mô tả trong Issue/User Story.
2. **Kiểm thử (Testing)**: Đã viết Unit Test / Integration Test bao phủ luồng chính và biên; pass 100%.
3. **Chất lượng (Code Quality)**: Vượt qua kiểm tra linting (`npm run lint`), không có lỗi TypeScript/syntax.
4. **Tích hợp liên tục (CI)**: Pipeline CI tự động kích hoạt và trả về kết quả màu xanh (Success).
5. **Đồng cấp kiểm tra (Peer Review)**: Có ít nhất 1 thành viên review code và Approve trên PR.
6. **Tài liệu & Ma trận truy vết**: Đã cập nhật tương ứng vào [`docs/traceability-matrix.md`](docs/traceability-matrix.md).

---

_Dự án được xây dựng trong khuôn khổ môn học Công nghệ phần mềm – Học kỳ I, Năm học 2026–2027._