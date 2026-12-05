import { ThumbnailRuntimeClient } from "@/app/(root)/thumbnail/_components/thumbnail-runtime-client";
import { isEventFreeThumbnail } from "@/lib/event-thumbnails";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function EventThumbnailPage({
  params,
}: {
  params: Promise<{ templateId: string }>;
}) {
  const { templateId } = await params;
  if (!isEventFreeThumbnail(templateId)) notFound();

  return <ThumbnailRuntimeClient backHref="/event" templateId={templateId} />;
}
