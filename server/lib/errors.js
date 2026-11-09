// Lỗi nghiệp vụ có mã ổn định để giao diện dịch ra thông báo thân thiện (xem translations: key trùng với code)
export class AppError extends Error {
  constructor(status, code, extra = {}) { super(code); this.status = status; this.code = code; this.extra = extra; }
}
export const businessRule = (code, extra) => new AppError(400, code, extra);
export const conflict = (code, extra) => new AppError(409, code, extra);
