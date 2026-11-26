import { Metadata } from "next";
import { MaterialsClient } from "./materials-client";

export const metadata: Metadata = {
  title: "Learning Materials & Resources | SPIP",
  description: "Upload, preview, organize into folders, and download curriculum materials and lecture notes",
};

export default function MaterialsPage() {
  return <MaterialsClient />;
}
