import { demoAuthorityDashboard, demoSaveManual } from "../demo/demoStore";

export const authorityDashboard = demoAuthorityDashboard;
export function saveManual(payload:object) {
  return demoSaveManual(payload as Parameters<typeof demoSaveManual>[0]);
}
