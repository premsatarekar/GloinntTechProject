// Every successful response has the same shape: { success, data, meta? }
export const sendOk = (res, data, meta) => res.status(200).json({ success: true, data, ...(meta && { meta }) });
export const sendCreated = (res, data) => res.status(201).json({ success: true, data });
export const sendNoContent = (res) => res.status(204).end();
