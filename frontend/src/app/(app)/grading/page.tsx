import { Metadata } from "next";
import { GradingClient } from "./grading-client";

export const metadata: Metadata = {
  title: "Teacher Essay Grading Workspace | SPIP",
  description: "Teacher grading command center with AI assistance, rubric alignments, and definitive grading authority",
};

export default function GradingPage() {
  return <GradingClient />;
}
