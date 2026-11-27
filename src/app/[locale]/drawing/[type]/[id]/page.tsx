import { DiagramType } from "@/src/components/provider/DrawingProvider";
import Canvas from "./ui";

export default async function Page({
  params,
}: {
  params: Promise<{ type: DiagramType; id: string }>;
}) {
  const { type, id } = await params;
  return <Canvas type={type} id={id} />;
}
