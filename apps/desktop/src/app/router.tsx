import { createHashRouter, Navigate } from "react-router";
import App from "../App";

const appElements = [
  "/dashboard",
  "/conversations",
  "/work",
  "/operations",
  "/knowledge",
  "/ventures",
  "/agents",
  "/procedures",
  "/approvals",
  "/identity",
  "/models"
].map((path) => ({ path, element: <App /> }));

export const router = createHashRouter([
  { path: "/", element: <Navigate to="/conversations" replace /> },
  ...appElements,
  { path: "*", element: <Navigate to="/conversations" replace /> }
]);
