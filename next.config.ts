import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["@electric-sql/pglite", "pg", "exceljs", "nodemailer"],
  devIndicators: { position: "bottom-right" },
};

export default nextConfig;
