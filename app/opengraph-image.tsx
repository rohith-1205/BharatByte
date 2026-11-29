/**
 * Generates the Open Graph social preview image (1200x630) for BharatByte
 * using next/og ImageResponse so shared links render cleanly.
 */
import { ImageResponse } from "next/og";

export const alt = "BharatByte: voice help for India's elders";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#FFF8EE",
          padding: "56px 64px",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "20px",
          }}
        >
          <div
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "18px",
              backgroundColor: "#2B3A8F",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: "22px",
                height: "22px",
                borderRadius: "9999px",
                backgroundColor: "#F28C28",
              }}
            />
          </div>
          <div
            style={{
              fontSize: "38px",
              fontWeight: 800,
              color: "#2B3A8F",
            }}
          >
            BharatByte
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "54px",
              fontWeight: 800,
              lineHeight: 1.15,
              color: "#2B3A8F",
            }}
          >
            When an app confuses your parents, BharatByte talks them through
            it.
          </div>
          <div
            style={{
              fontSize: "28px",
              fontWeight: 600,
              color: "#1A1F36",
            }}
          >
            Voice-first step-by-step guidance in Tamil, Hindi & English with
            built-in scam protection.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
          }}
        >
          <div style={{ display: "flex", gap: "16px" }}>
            {["Works without API keys", "Tamil · Hindi · English", "Never asks for OTP"].map(
              (chip) => (
                <div
                  key={chip}
                  style={{
                    backgroundColor: "#FFFFFF",
                    border: "2px solid #E5DAC5",
                    borderRadius: "9999px",
                    padding: "10px 24px",
                    fontSize: "22px",
                    fontWeight: 700,
                    color: "#2B3A8F",
                  }}
                >
                  {chip}
                </div>
              )
            )}
          </div>
          <div
            style={{
              height: "8px",
              width: "100%",
              borderRadius: "9999px",
              background: "linear-gradient(90deg, #F28C28 0%, #0E9F8E 100%)",
            }}
          />
        </div>
      </div>
    ),
    { ...size }
  );
}
