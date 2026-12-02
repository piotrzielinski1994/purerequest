import {
  createNoopWindowController,
  type WindowController,
} from "@pziel/pureui";
import { createContext, type ReactNode, useContext } from "react";

const WindowControllerContext = createContext<WindowController>(
  createNoopWindowController(),
);

export function WindowControllerProvider({
  controller,
  children,
}: {
  controller: WindowController;
  children: ReactNode;
}) {
  return (
    <WindowControllerContext.Provider value={controller}>
      {children}
    </WindowControllerContext.Provider>
  );
}

export function useWindowController(): WindowController {
  return useContext(WindowControllerContext);
}
