import {
  Button,
  Card,
  createTheme,
  type MantineColorsTuple,
  Paper,
  Textarea,
  TextInput,
} from "@mantine/core";
import type { Language } from "./language";

const saffron: MantineColorsTuple = [
  "#FFF6E3",
  "#FDECC8",
  "#FBE3B4",
  "#F5CC77",
  "#ECBA4E",
  "#E2A524",
  "#C78D14",
  "#A67208",
  "#8A5A00",
  "#6B4A08",
];

const ink: MantineColorsTuple = [
  "#F5EDE0",
  "#E6DCCB",
  "#CFC6B5",
  "#A69D8C",
  "#7D7568",
  "#5A544A",
  "#3F3A33",
  "#2A2620",
  "#1E1B16",
  "#14120F",
];

export function createAppTheme(language: Language) {
  const isArabic = language === "ar";
  const bodyFont = isArabic
    ? '"IBM Plex Sans Arabic", "IBM Plex Sans", sans-serif'
    : '"IBM Plex Sans", "IBM Plex Sans Arabic", sans-serif';
  const headingFont = isArabic
    ? '"Noto Kufi Arabic", "IBM Plex Sans Arabic", sans-serif'
    : '"IBM Plex Sans", "IBM Plex Sans Arabic", sans-serif';

  return createTheme({
    colors: {
      saffron,
      ink,
    },
    primaryColor: "saffron",
    primaryShade: 5,
    autoContrast: true,
    fontFamily: bodyFont,
    headings: {
      fontFamily: headingFont,
      fontWeight: isArabic ? "800" : "700",
      sizes: {
        h1: { fontSize: "60px", lineHeight: "1.2", fontWeight: "900" },
        h2: {
          fontSize: "24px",
          lineHeight: "1.3",
          fontWeight: isArabic ? "800" : "700",
        },
        h3: {
          fontSize: "19px",
          lineHeight: "1.4",
          fontWeight: isArabic ? "800" : "700",
        },
      },
    },
    radius: {
      xs: "12px",
      sm: "14px",
      md: "16px",
      lg: "22px",
      xl: "28px",
    },
    defaultRadius: "md",
    components: {
      Button: Button.extend({
        defaultProps: {
          radius: "md",
        },
        styles: (_theme, props) => {
          const isOutline = props.variant === "outline";
          return {
            root: {
              minHeight: "48px",
              fontFamily: headingFont,
              fontWeight: 600,
              fontSize: "15px",
              ...(props.variant === undefined || props.variant === "filled"
                ? {
                    backgroundColor: "var(--ocos-saffron)",
                    color: "var(--ocos-ink)",
                  }
                : {}),
              ...(isOutline
                ? {
                    backgroundColor: "transparent",
                    borderColor: "var(--ocos-ink)",
                    color: "var(--ocos-ink)",
                  }
                : {}),
            },
          };
        },
      }),
      TextInput: TextInput.extend({
        defaultProps: {
          radius: "xs",
        },
        styles: {
          input: {
            minHeight: "44px",
            backgroundColor: "var(--ocos-paper)",
            borderColor: "var(--ocos-sand)",
            color: "var(--ocos-text)",
          },
          label: {
            fontSize: "14px",
            fontWeight: 500,
            marginBottom: "6px",
          },
          error: {
            color: "var(--ocos-danger)",
            fontSize: "13px",
          },
        },
      }),
      Textarea: Textarea.extend({
        defaultProps: {
          radius: "xs",
        },
        styles: {
          input: {
            minHeight: "44px",
            backgroundColor: "var(--ocos-paper)",
            borderColor: "var(--ocos-sand)",
            color: "var(--ocos-text)",
          },
          label: {
            fontSize: "14px",
            fontWeight: 500,
            marginBottom: "6px",
          },
          error: {
            color: "var(--ocos-danger)",
            fontSize: "13px",
          },
        },
      }),
      Card: Card.extend({
        defaultProps: {
          radius: "lg",
          shadow: "none",
        },
        styles: {
          root: {
            backgroundColor: "var(--ocos-paper)",
            boxShadow: "none",
          },
        },
      }),
      Paper: Paper.extend({
        defaultProps: {
          radius: "lg",
          shadow: "none",
        },
        styles: {
          root: {
            backgroundColor: "var(--ocos-paper)",
            boxShadow: "none",
          },
        },
      }),
    },
  });
}
