/**
 * Permanently removes an account and everything the server holds for it.
 * Deleting the user row cascades to credentials, sessions, days and sync cursors; the other
 * tables reference the account only by email or id without a foreign key, so they are cleared here.
 * One batch, so deletion is all or nothing.
 */
export async function deleteAccount(db: D1Database, user: { id: string; email: string }): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM email_codes WHERE email = ?').bind(user.email),
    db.prepare('DELETE FROM challenges WHERE user_id = ? OR email = ?').bind(user.id, user.email),
    db.prepare('DELETE FROM users WHERE id = ?').bind(user.id),
  ]);
}
