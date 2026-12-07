import React from "react";
import ReactDOM from "react-dom/client";
import { AnimateUIProvider } from "@animate-ui/react/provider";
import "@fontsource/sora/400.css";
import "@fontsource/sora/500.css";
import "@fontsource/sora/600.css";
import "@fontsource/sora/700.css";
import "@fontsource/sora/800.css";
import { RouterProvider } from "react-router";
import { Toaster } from "sonner";
import { router } from "./app/router";
import "./tailwind.css";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AnimateUIProvider tempo={0.85}>
      <>
        <RouterProvider router={router} />
        <Toaster position="bottom-right" theme="dark" richColors closeButton />
      </>
    </AnimateUIProvider>
  </React.StrictMode>
);
