/** Log satu baris JSON. Tidak pernah mencatat token, nama, atau IP. */
export const log = (event: string, data: Record<string, unknown> = {}) => {
  if (process.env.LOG !== 'off') console.log(JSON.stringify({ t: new Date().toISOString(), event, ...data }));
};
