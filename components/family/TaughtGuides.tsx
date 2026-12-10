/**
 * Guides section of the family dashboard, for one parent: "Teach <name> a task"
 * as the primary button, then each taught task with its version and quiet
 * Preview / Edit / Restore / Remove actions.
 */
"use client";

import { useState } from "react";
import { BookOpen, Eye, History, Pencil, Trash2 } from "lucide-react";
import { Badge, Button, Card, EmptyState, SectionTitle } from "@/components/ui";
import type { FamilyElderSummary, FamilyGuideItem } from "@/lib/familyClient";

export function TaughtGuides({
  elder,
  guides,
  onTeach,
  onPreview,
  onEdit,
  onRestore,
  onRemove,
}: {
  elder: FamilyElderSummary;
  guides: FamilyGuideItem[];
  onTeach: () => void;
  onPreview: (guide: FamilyGuideItem) => void;
  onEdit: (guide: FamilyGuideItem) => void;
  onRestore: (guide: FamilyGuideItem, version: number) => void;
  onRemove: (guide: FamilyGuideItem) => void;
}) {
  // Only one task shows its version list at a time.
  const [restoreOpenId, setRestoreOpenId] = useState<string | null>(null);
  const canTeach = elder.status === "paired";

  return (
    <Card as="section" aria-label={`Guides for ${elder.displayName}`} tone="guide" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionTitle icon={BookOpen} tone="guide" as="h3" size="family">
          {elder.displayName}
        </SectionTitle>
        {canTeach && (
          <Button
            variant="primary"
            icon={BookOpen}
            aria-label={`Teach ${elder.displayName} a task`}
            onClick={onTeach}
          >
            Teach {elder.displayName} a task
          </Button>
        )}
      </div>

      {guides.length === 0 ? (
        <EmptyState
          text={
            canTeach
              ? "No tasks taught yet."
              : `Connect ${elder.displayName}'s phone first, then teach a task.`
          }
        />
      ) : (
        <div className="space-y-3">
          <h4 className="text-[16px] font-bold text-muted">Taught tasks</h4>
          <ul className="divide-y divide-line rounded-control border border-line">
            {guides.map((guide) => {
              const restoreExpanded = restoreOpenId === guide.id;
              return (
                <li key={guide.id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[18px] font-bold text-ink">{guide.task}</span>
                    <Badge tone="success" size="sm">
                      Published
                    </Badge>
                    <Badge tone="neutral" size="sm">
                      v{guide.currentVersion}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {guide.currentGuide && (
                      <Button
                        variant="secondary"
                        icon={Eye}
                        aria-label={`Preview ${guide.task}`}
                        onClick={() => onPreview(guide)}
                      >
                        Preview
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      icon={Pencil}
                      aria-label={`Edit ${guide.task}`}
                      onClick={() => onEdit(guide)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      icon={History}
                      aria-label={`Restore previous version of ${guide.task}`}
                      aria-expanded={restoreExpanded}
                      onClick={() => setRestoreOpenId(restoreExpanded ? null : guide.id)}
                    >
                      Restore previous version
                    </Button>
                    <Button
                      variant="ghost"
                      icon={Trash2}
                      aria-label={`Remove ${guide.task}`}
                      onClick={() => onRemove(guide)}
                      className="text-danger-ink hover:bg-danger-soft"
                    >
                      Remove
                    </Button>
                  </div>

                  {restoreExpanded && (
                    <div className="flex flex-wrap gap-2">
                      {guide.versions.map((ver) => (
                        <Button
                          key={ver.version}
                          variant="secondary"
                          icon={History}
                          onClick={() => onRestore(guide, ver.version)}
                        >
                          Restore v{ver.version}
                        </Button>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Card>
  );
}
