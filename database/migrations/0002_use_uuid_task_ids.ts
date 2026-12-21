import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Task ids move from sequential integers to UUIDs, which clients receive as
 * strings. Existing rows are kept: each one gets a fresh UUID, and every other
 * column is untouched. The old integers are not recoverable from the new ids,
 * so `down` renumbers rows in creation order instead.
 */
export default class extends BaseSchema {
  protected tableName = 'tasks'

  async up() {
    this.schema.raw(
      `alter table "${this.tableName}" add column "uuid_id" uuid not null default gen_random_uuid()`
    )
    this.schema.raw(
      `alter table "${this.tableName}" drop constraint "${this.tableName}_pkey"`
    )
    this.schema.raw(`alter table "${this.tableName}" drop column "id"`)
    this.schema.raw(
      `alter table "${this.tableName}" rename column "uuid_id" to "id"`
    )
    this.schema.raw(`alter table "${this.tableName}" add primary key ("id")`)
  }

  async down() {
    this.schema.raw(
      `alter table "${this.tableName}" add column "int_id" serial`
    )
    // The serial default numbers existing rows in physical order; renumber in
    // creation order so the oldest task gets the lowest id.
    this.schema.raw(
      `update "${this.tableName}" set "int_id" = numbered.position
       from (
         select "id", row_number() over (order by "created_at", "id") as position
         from "${this.tableName}"
       ) as numbered
       where "${this.tableName}"."id" = numbered."id"`
    )
    this.schema.raw(
      `select setval(pg_get_serial_sequence('${this.tableName}', 'int_id'), greatest(coalesce((select max("int_id") from "${this.tableName}"), 0), 1), (select count(*) > 0 from "${this.tableName}"))`
    )
    this.schema.raw(
      `alter table "${this.tableName}" drop constraint "${this.tableName}_pkey"`
    )
    this.schema.raw(`alter table "${this.tableName}" drop column "id"`)
    this.schema.raw(
      `alter table "${this.tableName}" rename column "int_id" to "id"`
    )
    this.schema.raw(`alter table "${this.tableName}" add primary key ("id")`)
  }
}
