import React, { cache } from "react";
import type { Metadata } from "next";
import ClientPublishedPage, {
  PublishedPageData,
} from "@/components/website/PageSections/ClientPublishedPage/ClientPublishedPage";
import { headers } from "next/headers";
import { extractPlainTextExcerpt, SITE_NAME, SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface PageProps {
  params: Promise<{ customUrl: string }>;
}

const getPublishedPage = cache(
  async (customUrl: string): Promise<PublishedPageData | null> => {
    const serverUrl = process.env.NEXT_PUBLIC_API_URL;
    if (!serverUrl) {
      throw new Error("NEXT_PUBLIC_API_URL is not defined in environment variables");
    }

    try {
      const headersList = await headers();
      const forwardedFor = headersList.get("x-forwarded-for");
      const realIp = headersList.get("x-real-ip");
      const clientIp = forwardedFor
        ? forwardedFor.split(",")[0].trim()
        : realIp || "127.0.0.1";

      const res = await fetch(
        `${serverUrl}/pages/${encodeURIComponent(customUrl)}/view`,
        {
          cache: "no-store",
          headers: {
            "x-forwarded-for": clientIp,
          },
        }
      );

      if (res.ok) {
        const json = await res.json();
        return (json.data as PublishedPageData) ?? null;
      }
    } catch (err) {
      console.error("Failed to fetch initial page data:", err);
    }

    return null;
  }
);

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { customUrl } = await params;
  const pageData = await getPublishedPage(customUrl);

  if (!pageData || pageData.isDeleted) {
    return {
      title: "Page Not Found",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const isPrivate = Boolean(pageData.isProtected || pageData.oneTimeView);
  const title = pageData.title?.trim() || customUrl;
  const description = isPrivate
    ? "Protected shared note on Blank Notes."
    : extractPlainTextExcerpt(pageData.content || "");
  const pageUrl = `${SITE_URL}/${encodeURIComponent(customUrl)}`;

  return {
    title,
    description,
    alternates: {
      canonical: `/${encodeURIComponent(customUrl)}`,
    },
    openGraph: {
      type: "article",
      title: `${title} | ${SITE_NAME}`,
      description,
      url: pageUrl,
    },
    twitter: {
      title: `${title} | ${SITE_NAME}`,
      description,
    },
    robots: isPrivate
      ? {
          index: false,
          follow: false,
        }
      : {
          index: true,
          follow: true,
        },
  };
}

export default async function PublishedPage({ params }: PageProps) {
  const { customUrl } = await params;
  const initialData = await getPublishedPage(customUrl);

  return <ClientPublishedPage customUrl={customUrl} initialData={initialData} />;
}
