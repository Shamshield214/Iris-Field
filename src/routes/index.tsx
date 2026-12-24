import { createFileRoute } from "@tanstack/react-router";
import { IrisField } from "@/components/iris-field";

export const Route = createFileRoute("/")({
  component: IrisField,
});
