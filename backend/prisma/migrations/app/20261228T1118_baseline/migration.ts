#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/4faf6283ce9e328a61489b7f91cdf120327647a52e3132b9e9677858c76896eb/contract';
import endContract from '../../snapshots/4faf6283ce9e328a61489b7f91cdf120327647a52e3132b9e9677858c76896eb/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createExtension({ schema: 'public', extension: 'pgcrypto' }),
      this.createTable({
        schema: 'public',
        table: 'CashShift',
        columns: [
          col('closed_at', 'timestamptz(6)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('closed_by', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('counted_cents', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('expected_cents', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('notes', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('opened_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('opened_by', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('opening_float_cents', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('variance_cents', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'CashShift_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'ClosurePeriod',
        columns: [
          col('closed_at', 'timestamp(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 6 } },
          }),
          col('closed_by', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('from_date', 'timestamp(6)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 6 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('period_key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('period_type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('reconciliation_json', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('to_date', 'timestamp(6)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 6 } },
          }),
          col('total_ht_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('total_ttc_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('total_vat_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('totals_json', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'ClosurePeriod_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'CreditNote',
        columns: [
          col('created_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('created_by', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('items_json', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('number', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('payment_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('reason', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('receipt_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('session_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('subtotal_ht_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('total_ttc_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('vat_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('year', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'CreditNote_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'Drink',
        columns: [
          col('category', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('name_en', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name_fr', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('price_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('taxable', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('vat_rate_percent', 'int4', {
            notNull: true,
            default: lit(20),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [primaryKey(['id'], { name: 'Drink_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'Payment',
        columns: [
          col('amount_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('created_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('created_by', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('currency', 'text', {
            notNull: true,
            default: lit('EUR'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('details_json', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('idempotency_key', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('method', 'text', {
            notNull: true,
            default: lit('cash'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('provider', 'text', {
            notNull: true,
            default: lit('cash'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('provider_ref', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('receipt_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('refund_operations_json', 'text', {
            notNull: true,
            default: lit('[]'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('refunded_cents', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('session_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('captured'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updated_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
        ],
        constraints: [primaryKey(['id'], { name: 'Payment_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'PaymentEvent',
        columns: [
          col('created_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('event_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('payload_json', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('provider', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'PaymentEvent_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'PendingOrder',
        columns: [
          col('created_at', 'timestamp(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 6 } },
          }),
          col('fulfilled_at', 'timestamp(6)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 6 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('items_json', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('session_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('pending'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('table_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('total_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'PendingOrder_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'PoolTable',
        columns: [
          col('created_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('number', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('available'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('table_type_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('total_used_seconds', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('used_since_maintenance_seconds', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [primaryKey(['id'], { name: 'PoolTable_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'Receipt',
        columns: [
          col('created_at', 'timestamp(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 6 } },
          }),
          col('discount_cents', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('items_json', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('number', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('session_ended_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('session_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('session_started_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('subtotal_ht_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('total_ttc_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('vat_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('year', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'Receipt_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'Session',
        columns: [
          col('created_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('ended_at', 'timestamptz(6)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('looking_for_players_count', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('looking_for_players_up_to', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('number_of_players', 'int4', { default: lit(1), codecRef: { codecId: 'pg/int4@1' } }),
          col('patron_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('pin', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('started_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('active'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('table_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [
          primaryKey(['id'], { name: 'Session_pkey' }),
          checkExpression(
            'Session_looking_for_players_count_check',
            sql`((looking_for_players_count IS NULL) OR ((looking_for_players_count >= 1) AND (looking_for_players_count <= 50)))`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'SessionPlayer',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('is_subscriber', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('joined_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('left_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('player_number', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('session_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('settled_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('settled_by', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('settled_table_cents', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('active'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [primaryKey(['id'], { name: 'SessionPlayer_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'Setting',
        columns: [
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('key', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('value', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'Setting_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'Subscription',
        columns: [
          col('active_from', 'timestamptz(6)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('active_until', 'timestamptz(6)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('auto_renew', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('created_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('current_period_start', 'timestamptz(6)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('monthly_fee_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('patron_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('plan_name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'Subscription_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'TabLineItem',
        columns: [
          col('corrected_from_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('quantity', 'numeric', {
            notNull: true,
            default: lit('1'),
            codecRef: { codecId: 'pg/numeric-bignumber@1' },
          }),
          col('session_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('total_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('unit_price', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('vat_amount_cents', 'int4', { default: lit(0), codecRef: { codecId: 'pg/int4@1' } }),
          col('vat_rate_percent', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('void_reason', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('voided_at', 'timestamp(6)', {
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 6 } },
          }),
          col('voided_by', 'text', { codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'TabLineItem_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'TableBackgroundImage',
        columns: [
          col('bytes', 'bytea', { notNull: true, codecRef: { codecId: 'pg/bytea@1' } }),
          col('content_type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
        ],
        constraints: [
          primaryKey(['id'], { name: 'TableBackgroundImage_pkey' }),
          checkExpression(
            'TableBackgroundImage_bytes_check',
            sql`((octet_length(bytes) >= 1) AND (octet_length(bytes) <= 5242880))`,
          ),
          checkExpression(
            'TableBackgroundImage_content_type_check',
            sql`(content_type = ANY (ARRAY['image/jpeg'::text, 'image/png'::text, 'image/webp'::text]))`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'TableType',
        columns: [
          col('background', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('background_opacity', 'int4', {
            notNull: true,
            default: lit(70),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('base_hourly_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('created_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('icon', 'text', {
            notNull: true,
            default: lit('american'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('max_used_hours', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('name_en', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name_fr', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('vat_rate_percent', 'int4', {
            notNull: true,
            default: lit(20),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [
          primaryKey(['id'], { name: 'TableType_pkey' }),
          checkExpression(
            'TableType_background_opacity_check',
            sql`((background_opacity >= 0) AND (background_opacity <= 100))`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Transaction',
        columns: [
          col('amount_cents', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('created_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('session_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('user_id', 'uuid', { codecRef: { codecId: 'pg/uuid@1' } }),
        ],
        constraints: [primaryKey(['id'], { name: 'Transaction_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'User',
        columns: [
          col('created_at', 'timestamptz(6)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 6 } },
          }),
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('name', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('preferred_language', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('preferred_theme', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('role', 'text', {
            notNull: true,
            default: lit('user'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [primaryKey(['id'], { name: 'User_pkey' })],
      }),
      this.createTable({
        schema: 'public',
        table: 'VenueEvent',
        columns: [
          col('all_day', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('end_time', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('event_date', 'date', { notNull: true, codecRef: { codecId: 'pg/date-string@1' } }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('start_time', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('table_type_ids_json', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updated_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id'], { name: 'VenueEvent_pkey' }),
          checkExpression(
            'VenueEvent_check',
            sql`((all_day AND (start_time IS NULL) AND (end_time IS NULL)) OR ((NOT all_day) AND (start_time ~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$'::text) AND (end_time ~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$'::text) AND (end_time > start_time)))`,
          ),
          checkExpression(
            'VenueEvent_title_check',
            sql`((char_length(btrim(title)) >= 1) AND (char_length(btrim(title)) <= 120))`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'WaitlistEntry',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'uuid', {
            notNull: true,
            default: fn(sql`gen_random_uuid()`),
            codecRef: { codecId: 'pg/uuid@1' },
          }),
          col('party_size', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('patron_name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('table_type_id', 'uuid', { notNull: true, codecRef: { codecId: 'pg/uuid@1' } }),
          col('table_type_name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id'], { name: 'WaitlistEntry_pkey' }),
          checkExpression('WaitlistEntry_party_size_check', sql`(party_size > 0)`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'user_sessions',
        columns: [
          col('expire', 'timestamp(6)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamp-date@1', typeParams: { precision: 6 } },
          }),
          col('sess', 'json', { notNull: true, codecRef: { codecId: 'pg/json@1' } }),
          col('sid', 'character varying', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1' },
          }),
        ],
        constraints: [primaryKey(['sid'], { name: 'user_sessions_pkey' })],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Setting',
        constraint: 'Setting_key_key',
        columns: ['key'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'User',
        constraint: 'User_email_key',
        columns: ['email'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CashShift',
        index: 'CashShift_opened_at_idx',
        columns: ['opened_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ClosurePeriod',
        index: 'ClosurePeriod_period_type_period_key_key',
        columns: ['period_type', 'period_key'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditNote',
        index: 'CreditNote_created_at_idx',
        columns: ['created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditNote',
        index: 'CreditNote_receipt_id_idx',
        columns: ['receipt_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'CreditNote',
        index: 'CreditNote_year_number_key',
        columns: ['year', 'number'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Payment',
        index: 'Payment_created_at_idx',
        columns: ['created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Payment',
        index: 'Payment_idempotency_key_key',
        columns: ['idempotency_key'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Payment',
        index: 'Payment_provider_ref_key',
        columns: ['provider_ref'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Payment',
        index: 'Payment_receipt_id_idx',
        columns: ['receipt_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Payment',
        index: 'Payment_session_id_idx',
        columns: ['session_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PaymentEvent',
        index: 'PaymentEvent_event_id_key',
        columns: ['event_id'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'PaymentEvent',
        index: 'PaymentEvent_provider_created_at_idx',
        columns: ['provider', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PendingOrder',
        index: 'PendingOrder_session_id_idx',
        columns: ['session_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PendingOrder',
        index: 'PendingOrder_status_idx',
        columns: ['status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PoolTable',
        index: 'PoolTable_table_type_id_idx',
        columns: ['table_type_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Receipt',
        index: 'Receipt_session_id_idx',
        columns: ['session_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Receipt',
        index: 'Receipt_year_number_key',
        columns: ['year', 'number'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Session',
        index: 'Session_table_id_idx',
        columns: ['table_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SessionPlayer',
        index: 'SessionPlayer_session_id_player_number_key',
        columns: ['session_id', 'player_number'],
        extras: { unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'SessionPlayer',
        index: 'SessionPlayer_session_id_status_idx',
        columns: ['session_id', 'status'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Subscription',
        index: 'Subscription_patron_id_idx',
        columns: ['patron_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'TabLineItem',
        index: 'TabLineItem_session_id_idx',
        columns: ['session_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'TabLineItem',
        index: 'TabLineItem_voided_at_idx',
        columns: ['voided_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'TabLineItem',
        index: 'idx_tablineitem_createdat',
        columns: ['created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'TabLineItem',
        index: 'idx_tablineitem_type',
        columns: ['type'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Transaction',
        index: 'Transaction_created_at_idx',
        columns: ['created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'VenueEvent',
        index: 'VenueEvent_event_date_idx',
        columns: ['event_date'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'WaitlistEntry',
        index: 'WaitlistEntry_table_type_id_created_at_idx',
        columns: ['table_type_id', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'user_sessions',
        index: 'IDX_user_sessions_expire',
        columns: ['expire'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'PoolTable',
        foreignKey: {
          name: 'PoolTable_table_type_id_fkey',
          columns: ['table_type_id'],
          references: { schema: 'public', table: 'TableType', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Session',
        foreignKey: {
          name: 'Session_patron_id_fkey',
          columns: ['patron_id'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Session',
        foreignKey: {
          name: 'Session_table_id_fkey',
          columns: ['table_id'],
          references: { schema: 'public', table: 'PoolTable', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SessionPlayer',
        foreignKey: {
          name: 'SessionPlayer_session_id_fkey',
          columns: ['session_id'],
          references: { schema: 'public', table: 'Session', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'TabLineItem',
        foreignKey: {
          name: 'TabLineItem_session_id_fkey',
          columns: ['session_id'],
          references: { schema: 'public', table: 'Session', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Transaction',
        foreignKey: {
          name: 'Transaction_session_id_fkey',
          columns: ['session_id'],
          references: { schema: 'public', table: 'Session', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Transaction',
        foreignKey: {
          name: 'Transaction_user_id_fkey',
          columns: ['user_id'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
