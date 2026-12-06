// SPDX-License-Identifier: Apache-2.0
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { bos, setBos } from "./bos";
import { Connect } from "./Connect";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Connect os={bos} local={() => bos} storageKey="writer">
      {(b) => {
        setBos(b);
        return <App />;
      }}
    </Connect>
  </StrictMode>,
);
