import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CampusFlow — Campus Complaint & Operations Platform",
    short_name: "CampusFlow",
    description: "One Campus. One Platform. Everything Connected.",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F9FC",
    theme_color: "#101828",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
