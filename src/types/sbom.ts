export type SbomPackage = {
  id: string;
  name: string;
  version: string | null;
  ecosystem: string | null;
};

export type SbomEdge = {
  from: string;
  to: string;
};

export type SbomSummary = {
  total: number;
  direct: number | null;
  ecosystems: { name: string; count: number }[];
  packages: SbomPackage[];
  rootId: string | null;
  edges: SbomEdge[];
  createdAt: string | null;
  graphTruncated: boolean;
};

export type SbomResponse =
  | { status: "pending"; reportId: string }
  | { status: "ready"; summary: SbomSummary }
  | { status: "error"; message: string };
