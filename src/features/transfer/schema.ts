// Zod schema cho transfer form — 1 lần chuyển tạo 2 transactions:
//   1 expense row (account_id=from, amount) — trừ tiền tài khoản gốc
//   1 income row  (account_id=to,   amount) — cộng tiền tài khoản đích
// Cùng note để user nhận biết là 1 transfer. Trigger hiện tại đã handle
// income/expense đúng nên không cần nhánh đặc biệt cho transfer.
//
// Khác withdrawal:
//   - Phí tùy chọn được ghi riêng thành chi tiêu của tài khoản gửi
//   - Không có category (chuyển tiền nội bộ — không có phân loại)
//   - Destination là user chọn, không auto-create cash wallet
//   - Validate same-account và cash-to-cash ở server (xem actions.ts)
import { z } from 'zod';

export type TransferMessages = {
  from_account_required: () => string;
  to_account_required: () => string;
  amount_required: () => string;
  amount_positive: () => string;
  date_required: () => string;
  date_invalid: () => string;
  note_max: () => string;
  fee_nonneg: () => string;
  category_required: () => string;
};

export const transferSchema = (t: TransferMessages) =>
  z.object({
    from_account_id: z.string().uuid(t.from_account_required()),
    to_account_id: z.string().uuid(t.to_account_required()),
    fee: z.string().default('0').refine((value) => Number.isFinite(Number(value)) && Number(value) >= 0, { message: t.fee_nonneg() }).transform(Number),
    fee_category_id: z.string().uuid(t.category_required()).or(z.literal('')).optional().transform((value) => value || undefined),
    amount: z
      .string()
      .min(1, t.amount_required())
      .refine((s) => Number.isFinite(Number(s)) && Number(s) > 0, {
        message: t.amount_positive(),
      })
      .transform((s) => Number(s)),
    occurred_at: z
      .string()
      .min(1, t.date_required())
      .refine((s) => !isNaN(Date.parse(s)), {
        message: t.date_invalid(),
      })
      .transform((s) => s.split('T')[0] ?? s),
    note: z
      .string()
      .max(200, t.note_max())
      .optional()
      .or(z.literal(''))
      .transform((v) => (v ? v : undefined)),
  }).superRefine((data, context) => {
    if (data.fee > 0 && !data.fee_category_id) context.addIssue({ code: 'custom', path: ['fee_category_id'], message: t.category_required() });
  });

export type TransferInput = z.infer<ReturnType<typeof transferSchema>>;
