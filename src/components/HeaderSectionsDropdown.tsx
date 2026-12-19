import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ChevronDown, LayoutGrid, type LucideIcon } from 'lucide-react';
import type { AppView } from '../App';
import {
  PROGRAM_CATEGORIES,
  type ProgramCategoryId,
} from '../data/programCatalog';
import { prefetchProgram } from '../utils/programPrefetch';
import { ProgramEmblem } from './ProgramEmblem';
import { useDropdownViewportBounds } from '../hooks/useDropdownViewportBounds';

export interface PlatformSectionItem {
  id: AppView;
  category: ProgramCategoryId;
  domId: string;
  label: string;
  keywords?: string;
  icon: LucideIcon;
}

interface HeaderSectionsDropdownProps {
  currentView: AppView;
  sections: ReadonlyArray<PlatformSectionItem>;
  onSelectView: (view: AppView) => void;
  onPrewarmView?: (view: AppView) => void;
}

export const HeaderSectionsDropdown: React.FC<HeaderSectionsDropdownProps> = ({
  currentView,
  sections,
  onSelectView,
  onPrewarmView,
}) => {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useDropdownViewportBounds({
    open,
    triggerRef: dropdownRef,
    panelRef,
    defaultMaxGroupsHeight: 460,
  });

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }
    function handleWindowBlur() {
      if (document.activeElement?.tagName === 'IFRAME') {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, []);

  return (
    <div className="header-sections-dropdown-container" ref={dropdownRef}>
      <button
        type="button"
        id="header-sections-btn"
        className={`header-nav-btn header-sections-trigger ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="قائمة الأقسام"
      >
        <LayoutGrid className="header-nav-icon w-4 h-4" strokeWidth={2.1} aria-hidden="true" />
        <span className="header-nav-label">الأقسام</span>
        <ChevronDown
          className={`header-sections-chevron ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={panelRef}
            initial="closed"
            animate="open"
            exit="closed"
            variants={{
              closed: {
                opacity: 0,
                y: -8,
                transition: {
                  duration: 0.13,
                  ease: [0.4, 0, 1, 1],
                },
              },
              open: {
                opacity: 1,
                y: 0,
                transition: {
                  duration: 0.18,
                  ease: [0.16, 1, 0.3, 1],
                },
              },
            }}
            className="topic-dropdown-wrapper header-sections-dropdown-wrapper"
            role="menu"
            aria-label="أقسام المنصة"
          >
            <span className="topic-dropdown-caret" aria-hidden="true" />

            <div className="topic-dropdown-menu">
              <div className="header-sections-groups">
                {PROGRAM_CATEGORIES.map((category, groupIndex) => {
                  const items = sections.filter((section) => section.category === category.id);
                  if (items.length === 0) return null;
                  const gridColsClass =
                    items.length === 1
                      ? 'is-cols-1'
                      : items.length === 3
                        ? 'is-row-wrap'
                        : 'is-cols-2';

                  return (
                    <div
                      key={category.id}
                      className={`header-sections-group ${groupIndex > 0 ? 'has-divider' : ''}`}
                      role="group"
                      aria-label={category.shortLabel}
                    >
                      <div className="header-sections-group-header">
                        <span className="header-sections-group-title">{category.shortLabel}</span>
                      </div>

                      <div className={`header-sections-grid ${gridColsClass}`}>
                        {items.map((section) => {
                          const Icon = section.icon;
                          const isActive = currentView === section.id;
                          return (
                            <button
                              key={section.id}
                              type="button"
                              id={section.domId}
                              role="menuitem"
                              aria-current={isActive ? 'page' : undefined}
                              className={`header-sections-grid-item ${isActive ? 'is-active' : ''}`}
                              onMouseEnter={() => {
                                prefetchProgram(section.id);
                                onPrewarmView?.(section.id);
                              }}
                              onFocus={() => {
                                prefetchProgram(section.id);
                                onPrewarmView?.(section.id);
                              }}
                              onPointerDown={() => {
                                prefetchProgram(section.id);
                                onPrewarmView?.(section.id);
                              }}
                              onClick={() => {
                                setOpen(false);
                                onSelectView(section.id);
                              }}
                            >
                              <span className="header-sections-item-main">
                                <span className="header-sections-item-icon is-emblem" aria-hidden="true">
                                  {section.id !== 'home' ? (
                                    <ProgramEmblem programId={section.id} size={22} />
                                  ) : (
                                    <Icon className="w-3.5 h-3.5" strokeWidth={isActive ? 2.25 : 2} />
                                  )}
                                </span>
                                <span className="header-sections-item-title">
                                  {section.label}
                                </span>
                              </span>
                              {isActive && (
                                <Check className="header-sections-item-check" aria-label="القسم الحالي" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
