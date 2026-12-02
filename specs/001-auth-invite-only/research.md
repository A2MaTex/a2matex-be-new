# Phase 0 — Research: Xác thực theo lời mời

**Feature**: `001-auth-invite-only` | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

Mỗi mục dưới đây là một điểm spec để ngỏ phần "làm bằng cách nào", đã được chốt tại đây để
không nổi lên lần đầu trong `tasks.md`. Mọi kết luận đều dựa trên bằng chứng đọc được từ
repo này hoặc repo nguồn `a2matex-be`, không dựa trên giả định.

---

## R1 — Index duy nhất trên biểu thức `lower(...)` tạo thế nào?

**Quyết định**: viết tay câu lệnh `CREATE UNIQUE INDEX` trong file migration, sinh khung bằng
`prisma migrate dev --create-only` rồi bổ sung SQL. Không khai báo trong `schema.prisma`.

**Lý do**: Prisma không diễn đạt được index trên biểu thức. Repo nguồn đã giải quyết đúng
cách này và nó đã chạy trên production:

```sql
CREATE UNIQUE INDEX "User_username_idx" ON "User" (lower(username)) WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX "User_email_idx"    ON "User" (lower(email))    WHERE "deletedAt" IS NULL;
```

Schema bên đó chỉ để lại chú thích `/// This model contains an expression index which requires
additional setup for migrations.` — tức là chấp nhận schema và database lệch nhau ở điểm này,
có ghi chú.

**Hình dạng cho feature này** (thêm phạm vi Organization theo FR-044):

```sql
CREATE UNIQUE INDEX "User_organizationId_email_idx"
  ON "User" ("organizationId", lower(email))    WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX "User_organizationId_username_idx"
  ON "User" ("organizationId", lower(username)) WHERE "deletedAt" IS NULL;
```

**Phương án đã loại**: dùng cột sinh sẵn (`generated column`) lưu `lower(email)` rồi đánh
`@@unique` lên cột đó — Prisma khai báo được, nhưng thêm một cột thừa vào mọi truy vấn
`SELECT *` và lệch khỏi cách repo nguồn đã làm mà không được gì thêm.

---

## R2 — Chống dò: thêm thư viện hay dùng Redis sẵn có?

**Quyết định**: **không thêm phụ thuộc**. Bổ sung một method có kiểu vào `CacheProvider`:

```ts
IncrementWithExpiry(prefixKey: string, key: string, ttl: CacheExpiration): Promise<number>;
```

và cài đặt bằng `INCR` + `EXPIRE` (chỉ đặt TTL khi giá trị trả về là 1) trong
`RedisCacheProvider`. Guard chống dò đọc bộ đếm này.

**Lý do**:

- `@nestjs/throttler` kéo theo **hai** phụ thuộc mới (bản thân nó, cộng một adapter lưu trạng
  thái trên Redis — bộ nhớ trong của nó không dùng được nếu sau này chạy nhiều instance).
  Nguyên tắc VI của constitution cấm thêm phụ thuộc cho nhu cầu mà hạ tầng sẵn có đã đáp ứng.
  Redis đã chạy sẵn trong compose production và đã được dùng cho cache quyền-theo-vai-trò.
- `CacheProvider` hiện **không có** phép tăng nguyên tử — đã kiểm: interface chỉ có
  `SetState`/`GetState`/sorted set/`AcquireLock`. Nên phải bổ sung gì đó.
- Có hai cách bổ sung. `GetClient(): unknown` cho phép chạm thẳng vào client Redis **mà không
  đụng interface** — nhưng đã kiểm toàn bộ `src/`: **chưa chỗ nào dùng `GetClient()`**, nên nó
  không phải tiền lệ của repo, và kiểu trả về `unknown` buộc phải ép kiểu. Ngược lại
  `AcquireLock`/`ReleaseLock` **chính là** tiền lệ: một thao tác Redis nguyên tử được bọc
  thành method có kiểu trên interface. Đi theo tiền lệ đó.

**Phạm vi triển khai hiện tại**: production chạy **một container API** (`a2matex-app`,
không khai báo replicas). Bộ đếm trong bộ nhớ sẽ chạy được hôm nay — nhưng Redis không tốn
thêm gì và không sập khi thêm instance, nên không có lý do chọn bộ nhớ trong.

---

## R3 — Bộ đếm số lần nhập sai OTP lưu ở đâu? (FR-056)

**Quyết định**: lưu **trong cơ sở dữ liệu**, thêm cột đếm vào `VerificationCode`. Không lưu
trên Redis.

**Lý do**: bộ đếm phải sống và chết **cùng với mã OTP**. FR-056 yêu cầu vượt ngưỡng thì mã bị
tiêu huỷ ngay — tức bộ đếm và mã là một đơn vị, và việc tiêu huỷ phải nguyên tử với việc đếm.
Nếu bộ đếm nằm trên Redis còn mã nằm trong database thì hai thứ trôi khỏi nhau: Redis bị xoá
hoặc khởi động lại là bộ đếm về 0 trong khi mã vẫn còn hạn — đúng kịch bản kẻ tấn công cần.
Mã OTP vốn đã có vòng đời riêng trong bảng (`expiresAt`, bị xoá sau khi dùng theo FR-026, bị
tiêu huỷ khi thu hồi quyền theo FR-055), nên thêm một cột vào đó không tạo khái niệm mới.

**Phân biệt với R2**: giới hạn **tần suất** (FR-057 chậm dần khi sai mật khẩu, FR-058 giới hạn
gửi OTP) thì ngược lại — đó là trạng thái tạm, tự hết hạn, không gắn với bản ghi nào, mất đi
cũng chỉ làm hệ thống dễ dãi hơn trong chốc lát chứ không mở ra cửa tấn công. Loại đó thuộc
về Redis. Hai loại trạng thái khác nhau, hai chỗ lưu khác nhau — có chủ đích.

**Phương án đã loại**: đếm trên Redis cho cả hai loại (đơn giản hơn, nhưng đánh đổi bằng đúng
lỗ hổng mà FR-056 sinh ra để bịt).

---

## R4 — Xác định Organization của request mà không thêm thông tin vào token (FR-047)

**Quyết định**: guard đọc `organizationId` từ **bản ghi tài khoản** của người đang đăng nhập,
trong cùng truy vấn vốn đã nạp trạng thái và vai trò, rồi gắn vào request để tầng dưới dùng.
Không thêm claim vào JWT, không nhận tham số từ client.

**Lý do**: guard hiện tại **đã** truy vấn bảng tài khoản mỗi request (kiểm trạng thái, kiểm
vai trò hoạt động, kiểm phiên) — thêm một cột vào `select` là **không tốn thêm truy vấn nào**.
Ngược lại, đưa vào token thì token trở thành bản sao có thể cũ: FR-047 yêu cầu đổi Organization
có hiệu lực ngay ở request kế tiếp, mà token thì sống tới 10 phút.

---

## R5 — Vô hiệu hoá toàn bộ phiên và refresh token (FR-031, FR-051, FR-053)

**Quyết định**: thêm thao tác xoá hàng loạt refresh token theo tài khoản, và bổ sung kiểm tra
trạng thái phiên vào luồng làm mới.

**Lý do**: đã kiểm repo nguồn — `deleteRefreshToken` chỉ nhận `{ id }` hoặc `{ token }`, tức
xoá **một** dòng; không có đường nào vô hiệu hoá toàn bộ token của một tài khoản. Và
`rotateRefreshToken` cập nhật phiên rồi cấp token mới **mà không kiểm phiên còn sống hay
không** — đây chính là lỗi FR-051 mô tả: người gọi nhận phản hồi thành công kèm cặp token vô
dụng. Cả hai là năng lực mới, không phải phần mang sang được.

---

## R6 — Thứ tự kiểm tra ở cửa đăng nhập mật khẩu (FR-008a)

**Quyết định**: so khớp mật khẩu **trước**, rồi mới xét trạng thái tài khoản.

**Lý do**: repo nguồn làm ngược lại — tìm tài khoản, ném lỗi "bị khoá" ở ngay bước sau, và chỉ
so mật khẩu sau đó. Hệ quả là gõ email kèm mật khẩu bừa cũng phân biệt được tài khoản có tồn
tại hay không. FR-008a yêu cầu chỉ tiết lộ sau khi người gọi chứng minh được quyền sở hữu, nên
thứ tự phải đảo. Chi phí: luôn phải chạy phép băm kể cả khi tài khoản không tồn tại — và đó là
điều **mong muốn**, vì thời gian phản hồi bằng nhau cũng là một kênh rò nếu để lệch.

---

## R7 — Thay thế thư viện ngày tháng không có trong repo

**Quyết định**: tính mốc hết hạn bằng `new Date(Date.now() + ms(<chuỗi cấu hình>))`.

**Lý do**: service auth nguồn dùng một hàm cộng mili giây từ một thư viện ngày tháng **không
có** trong `package.json` của repo này. Thư viện `ms` thì đã có sẵn và đang được dùng cho cấu
hình thời hạn token lẫn cookie. Thêm một phụ thuộc chỉ để cộng mili giây là đúng thứ Nguyên
tắc VI cấm.

---

## R8 — Tra cứu tài khoản theo email, có phạm vi Organization

**Quyết định**: giữ truy vấn SQL thô dạng `lower(email) = lower($1) AND "organizationId" = $2`,
kèm lọc `deletedAt IS NULL`.

**Lý do**: repo nguồn đã ghi rõ lý do không dùng bộ lọc không-phân-biệt-hoa-thường của Prisma —
nó dịch thành `ILIKE`, mà `ILIKE` coi `%` và `_` trong tham số là **ký tự đại diện**. Một địa
chỉ như `a_b@cty.com` sẽ khớp nhầm sang tài khoản khác và bị liên kết sai. Đây đúng là tình
huống FR-007 và mục Edge Cases bắt phải tránh. Thêm nữa, `lower(email) =` dùng được index ở
R1, còn `ILIKE` thì không.

---

## R9 — Mã xác thực phải neo theo Organization

**Quyết định**: thêm `organizationId` vào `VerificationCode`, đổi khoá duy nhất thành
`(organizationId, email, type)`, và chỉnh phép ghi-đè khi tạo mã theo khoá mới.

**Lý do**: đã nêu đầy đủ trong mục Giả định của spec. Nhắc lại ở đây vì nó là **thay đổi
schema**, nên phải nằm trong cùng migration với R1 theo Nguyên tắc III.

---

## R10 — Đổi tên vai trò `CUSTOMER` → `TESTER`

**Quyết định**: đổi tên hằng số và cập nhật dữ liệu đã seed trong cùng migration.

**Lý do**: tên vai trò được lưu dưới dạng chuỗi trong bảng vai trò và được tra cứu theo tên.
Đổi hằng số trong mã nguồn mà không cập nhật dòng dữ liệu tương ứng sẽ làm mọi tra cứu vai trò
mặc định thất bại ngay khi khởi động — tức là FR-003 hỏng. Các điểm phải đổi đồng thời: hằng số
tên vai trò, script seed vai trò, script seed quyền, và repository dùng chung (gồm cả hàm kiểm
tra "có phải khách hàng đang hoạt động không", vốn mang tên theo vai trò cũ).

---

## Những gì KHÔNG cần nghiên cứu

| Chủ đề | Vì sao đã rõ |
| --- | --- |
| Khung ứng dụng, xác thực dữ liệu đầu vào, tài liệu API | Đã cố định bởi repo nền, không có lựa chọn nào mở |
| Băm mật khẩu | Dịch vụ băm đã có sẵn trong tầng dùng chung, dùng lại nguyên trạng |
| Gửi email OTP | Dịch vụ email đã có sẵn và đang hoạt động |
| Thuộc tính cookie xác thực | Đã kiểm: chỉ gửi qua HTTP, `sameSite` phù hợp, bật `secure` ở production, giới hạn đường dẫn — không cần đổi |
| Luồng trao đổi mã uỷ quyền với Google/GitHub | Hai client ở repo nguồn đã chuẩn hoá danh tính, có thời hạn chờ, có xử lý lỗi — mang sang gần như nguyên trạng |
