# Báo cáo bài tập: Một yêu cầu hỏng làm cả web tắt (`ex02`)

## 1. Tái hiện lỗi trước khi sửa

Khởi động máy chủ (`npm run server` / `node server/index.js`) và gửi các dữ liệu sai (sai dạng, để trống, `null`, thiếu trường) vào đường **Đặt lịch** (`POST /api/bookings`) và **Hủy lịch** (`PATCH /api/bookings/1/cancel`). Sau mỗi lần gửi, gọi `GET /api/health` để kiểm tra máy chủ còn chạy hay đã tắt.

| STT | Đường gọi | Dữ liệu gửi | Máy chủ trả | Còn chạy? |
|---|---|---|---|---|
| 1 | Đặt lịch (`POST /api/bookings`) | `{bad` (sai dạng) | Không trả lời (`ECONNRESET`) | **Không** (tắt với `SyntaxError`) |
| 2 | Đặt lịch (`POST /api/bookings`) | `""` (để trống) | Không trả lời (`ECONNRESET`) | **Không** (tắt với `SyntaxError`) |
| 3 | Đặt lịch (`POST /api/bookings`) | `null` | Không trả lời (`ECONNRESET`) | **Không** (tắt với `TypeError`) |
| 4 | Đặt lịch (`POST /api/bookings`) | `{}` (thiếu trường) | `400 {"error":"Thông tin chưa hợp lệ"}` | Có (`200 OK`) |
| 5 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `{bad` (sai dạng) | Không trả lời (`ECONNRESET`) | **Không** (tắt với `SyntaxError`) |
| 6 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `null` | `200 {"ok":true,"id":1,"status":"cancelled","cancelledIds":[1]}` (chưa chặn dữ liệu sai dạng) | Có (`200 OK`) |
| 7 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `""` (để trống) | `200 {"ok":true,"id":1,"status":"cancelled","cancelledIds":[1]}` (mặc định `scope: "single"`) | Có (`200 OK`) |
| 8 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `{}` (thiếu trường) | `200 {"ok":true,"id":1,"status":"cancelled","cancelledIds":[1]}` (mặc định `scope: "single"`) | Có (`200 OK`) |

### Nguyên văn dòng lỗi thu được từ cửa sổ máy chủ

1. Khi gửi `{bad` vào `POST /api/bookings`:
```text
SyntaxError: Expected property name or '}' in JSON at position 1 (line 1 column 2)
    at JSON.parse (<anonymous>)
    at Server.<anonymous> (file:///d:/homework-session-13-bank/ex02/app/server/index.js:110:23)
    at process.processTicksAndRejections (node:internal/process/task_queues:105:5)
```

2. Khi gửi `""` vào `POST /api/bookings`:
```text
SyntaxError: Unexpected end of JSON input
    at JSON.parse (<anonymous>)
    at Server.<anonymous> (file:///d:/homework-session-13-bank/ex02/app/server/index.js:110:23)
    at process.processTicksAndRejections (node:internal/process/task_queues:105:5)
```

3. Khi gửi `null` vào `POST /api/bookings`:
```text
TypeError: Cannot destructure property 'roomId' of 'body' as it is null.
    at Server.<anonymous> (file:///d:/homework-session-13-bank/ex02/app/server/index.js:112:7)
    at process.processTicksAndRejections (node:internal/process/task_queues:105:5)
```

4. Khi gửi `{bad` vào `PATCH /api/bookings/1/cancel`:
```text
SyntaxError: Expected property name or '}' in JSON at position 1 (line 1 column 2)
    at JSON.parse (<anonymous>)
    at Server.<anonymous> (file:///d:/homework-session-13-bank/ex02/app/server/index.js:201:27)
    at process.processTicksAndRejections (node:internal/process/task_queues:105:5)
```

Chi tiết log đầy đủ xem tại `evidence/01-reproduce-before-fix.txt`.

## 2. Nguyên nhân gốc rễ và cách sửa

- **Nguyên nhân:**
  1. `POST /api/bookings` và `PATCH|POST /api/bookings/:id/cancel` gọi trực tiếp `JSON.parse(raw)` không có `try/catch`, đồng thời không kiểm tra kết quả sau khi parse có phải JSON object hợp lệ hay không (nên `null` làm sập destructuring ở đặt lịch, và bị bỏ qua ở hủy lịch).
  2. Hàm callback `async (request, response) => { ... }` trong `createServer` không có khối `try/catch` ngoài cùng, nên mọi ngoại lệ không được bắt đều trở thành unhandled promise rejection và làm tiến trình Node.js tắt hẳn.
- **Cách sửa:**
  1. Viết trước 3 test hồi quy trong `tests/safety.api.test.js` kiểm tra dữ liệu hỏng (`{bad`, `""`, `null`, `[]`, `123`, `"{}"`...) cho cả 3 đường đọc JSON body (`POST /api/bookings`, `PATCH|POST /api/bookings/:id/cancel`, `PATCH /api/bookings/:id/reschedule`), xác nhận test trượt trước khi sửa (`26 pass / 3 fail`, xem `evidence/02-failing-tests.txt`).
  2. Thêm hàm dùng chung `readJsonObject(request, {allowEmpty})` trong `server/index.js` để parse JSON an toàn, chỉ chấp nhận plain object (từ chối JSON lỗi, `null`, mảng, kiểu nguyên thủy bằng mã `400` kèm lời báo tiếng Việt `{"error":"Dữ liệu gửi lên không hợp lệ"}`). Áp dụng thống nhất cho cả 3 endpoint: đặt lịch, hủy lịch, và đổi giờ (`reschedule`).
  3. Bọc toàn bộ request handler của `createServer` bằng `try/catch` trả `500` JSON an toàn để máy chủ không bao giờ tắt dù nhận yêu cầu bất thường.

## 3. Kiểm tra lại sau khi sửa

Gửi lại đúng 8 dữ liệu trong bảng mục 1 sau khi sửa `server/index.js`:

| STT | Đường gọi | Dữ liệu gửi | Máy chủ trả | Còn chạy? |
|---|---|---|---|---|
| 1 | Đặt lịch (`POST /api/bookings`) | `{bad` (sai dạng) | `400 {"error":"Dữ liệu gửi lên không hợp lệ"}` | **Có** (`200 OK`) |
| 2 | Đặt lịch (`POST /api/bookings`) | `""` (để trống) | `400 {"error":"Dữ liệu gửi lên không hợp lệ"}` | **Có** (`200 OK`) |
| 3 | Đặt lịch (`POST /api/bookings`) | `null` | `400 {"error":"Dữ liệu gửi lên không hợp lệ"}` | **Có** (`200 OK`) |
| 4 | Đặt lịch (`POST /api/bookings`) | `{}` (thiếu trường) | `400 {"error":"Thông tin chưa hợp lệ"}` | **Có** (`200 OK`) |
| 5 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `{bad` (sai dạng) | `400 {"error":"Dữ liệu gửi lên không hợp lệ"}` | **Có** (`200 OK`) |
| 6 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `null` | `400 {"error":"Dữ liệu gửi lên không hợp lệ"}` | **Có** (`200 OK`) |
| 7 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `""` (để trống) | `200 {"ok":true,"id":1,"status":"cancelled","cancelledIds":[1]}` | **Có** (`200 OK`) |
| 8 | Hủy lịch (`PATCH /api/bookings/1/cancel`) | `{}` (thiếu trường) | `200 {"ok":true,"id":1,"status":"cancelled","cancelledIds":[1]}` | **Có** (`200 OK`) |

- Kết quả chạy lại bộ test (`npm test`): **29/29 test qua** (`0 fail`), xem `evidence/03-passing-tests.txt`.
- Kết quả gửi lại 8 payload trên máy chủ thật: xem `evidence/04-verify-after-fix.txt`.
