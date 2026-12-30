# Nhật ký giao việc

## 1. Lời giao đã dùng

| Lần | Lời giao (chép nguyên văn) | Agent trả về gì | Bạn kiểm thế nào |
|---|---|---|---|
| 1 | Dự án `ex02/app`: máy chủ bị tắt hẳn khi nhận dữ liệu hỏng với lỗi `SyntaxError: Expected property name or '}' in JSON at position 1 (line 1 column 2) at JSON.parse (<anonymous>) at Server.<anonymous> (server/index.js:110:23)`, `SyntaxError: Unexpected end of JSON input`, `TypeError: Cannot destructure property 'roomId' of 'body' as it is null` và `SyntaxError` tương tự tại `server/index.js:201:27` (hủy lịch). Hãy viết test trượt trước trong `tests/safety.api.test.js`, sau đó sửa mọi đường API cùng kiểu lỗi để trả 400 kèm lời báo tiếng Việt và đảm bảo dù nhận gì máy chủ cũng không được tắt. | Agent thêm 3 test mới trong `tests/safety.api.test.js` (bao phủ `POST /api/bookings`, `PATCH/POST /api/bookings/:id/cancel`, `PATCH /api/bookings/:id/reschedule`), chạy `npm test` xác nhận 3 test trượt trước khi sửa; sau đó thêm hàm `readJsonObject` và bọc `try/catch` toàn bộ request handler trong `server/index.js`, rồi chạy lại toàn bộ bộ test. | Chạy `npm test` xác nhận 29/29 test qua; khởi chạy `server/index.js` và gửi lại đủ 8 payload hỏng (`{bad`, `""`, `null`, `{}` cho cả đặt lịch và hủy lịch), sau mỗi lần kiểm `GET /api/health` đều trả `200 OK` và các payload sai dạng đều trả `400` tiếng Việt. |

## 2. Một chỗ agent làm lệch hoặc làm thiếu

- Lệch gì: Không phát hiện chỗ lệch so với quy tắc nghiệp vụ. Tuy nhiên khi soi kỹ đường `PATCH /api/bookings/:id/cancel` với payload `null`, trước khi sửa máy chủ không sập (nhờ `parsed?.scope`) nhưng vẫn tự hủy lịch trả `200 OK` thay vì từ chối `400`.
- Phát hiện bằng cách nào: Tái hiện trực tiếp đủ 8 trường hợp trên cả hai đường đặt lịch và hủy lịch (không chỉ dừng ở lỗi `SyntaxError` của `{bad`) rồi đối chiếu từng phản hồi với quy tắc nghiệp vụ "Dữ liệu gửi lên sai dạng thì máy chủ trả 400 kèm lời báo tiếng Việt".
- Đã xử lý và kiểm lại ra sao: Yêu cầu `readJsonObject` kiểm tra chặt `!parsed || typeof parsed !== 'object' || Array.isArray(parsed)` cho cả 3 endpoint (`bookings`, `cancel`, `reschedule`), bổ sung test khẳng định lịch vẫn giữ trạng thái `booked` khi gửi `null`/`{bad`/`[]`/`123` vào `/cancel`, và kiểm lại toàn bộ 29 test cùng 8 kịch bản gửi trực tiếp đều đạt.
