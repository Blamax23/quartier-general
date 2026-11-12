import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Pas de globals Vitest : le démontage entre deux tests est explicite.
afterEach(cleanup);
