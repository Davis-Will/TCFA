import { Metadata } from "next";
import { AcademicReportsClient } from "./academic-reports-client";

export const metadata: Metadata = {
  title: "Academic Reports & Terminal Results | SPIP",
  description: "Manage school grading policies, report card layouts, and generate student terminal report cards with academic intelligence",
};

export default function AcademicReportsPage() {
  return <AcademicReportsClient />;
}
