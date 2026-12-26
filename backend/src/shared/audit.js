/** Writes one history row. Always pass the transaction, so history and data are saved together. */
export const audit = {
  async write(trx, { user, entityType, entityId, action, before = null, after = null, employeeId = null, projectId = null }) {
    await trx('audit_logs').insert({
      actorUserId: user.id,
      entityType,
      entityId,
      action,
      beforeData: before && JSON.stringify(before),
      afterData: after && JSON.stringify(after),
      employeeId,
      projectId,
    });
  },
};
