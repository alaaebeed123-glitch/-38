import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Check, ChevronDown } from 'lucide-react';
import { TAJWEED_TOPICS } from './tajweedConfig';
import { playTabSwitch } from '../../utils/feedbackEffects';
import { prefetchTajweedTopic } from '../../utils/programPrefetch';
import { toArabicDigits } from '../../utils/mushafData';
import { useDropdownViewportBounds } from '../../hooks/useDropdownViewportBounds';

interface TajweedTopicDropdownProps {
  currentTopic: string;
  onSelectTopic: (topicId: string) => void;
}

export const TajweedTopicDropdown: React.FC<TajweedTopicDropdownProps> = ({
  currentTopic,
  onSelectTopic,
}) => {
  const [topicDropdownOpen, setTopicDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useDropdownViewportBounds({
    open: topicDropdownOpen,
    triggerRef: dropdownRef,
    panelRef,
    defaultMaxGroupsHeight: 360,
  });

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setTopicDropdownOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setTopicDropdownOpen(false);
      }
    }
    function handleWindowBlur() {
      if (document.activeElement?.tagName === 'IFRAME') {
        setTopicDropdownOpen(false);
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
    <div className="topic-switcher-container" ref={dropdownRef}>
      <button
        type="button"
        id="topic-selector-btn"
        className={`topic-switcher-btn ${topicDropdownOpen ? 'is-open' : ''}`}
        onClick={() => setTopicDropdownOpen((prev) => !prev)}
        aria-expanded={topicDropdownOpen}
        aria-haspopup="menu"
        aria-label="قائمة أبواب التجويد"
      >
        <BookOpen className="topic-switcher-icon" strokeWidth={2.1} aria-hidden="true" />
        <span className="topic-switcher-text">أبواب التجويد</span>
        <ChevronDown
          className={`topic-switcher-chevron ${topicDropdownOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      <AnimatePresence>
        {topicDropdownOpen && (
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
            className="topic-dropdown-wrapper header-sections-dropdown-wrapper tajweed-topic-dropdown-wrapper"
            role="menu"
            aria-label="فهرس أبواب التجويد"
          >
            <span className="topic-dropdown-caret" aria-hidden="true" />

            <div className="topic-dropdown-menu">
              <div className="header-sections-groups tajweed-dropdown-groups">
                <div className="header-sections-grid is-cols-1 tajweed-dropdown-grid">
                  {TAJWEED_TOPICS.map((topic, index) => {
                    const isSelected = topic.id === currentTopic;
                    return (
                      <button
                        key={topic.id}
                        type="button"
                        role="menuitem"
                        aria-current={isSelected ? 'page' : undefined}
                        className={`header-sections-grid-item reading-unit-dropdown-item tajweed-dropdown-item ${isSelected ? 'is-active' : ''}`}
                        onMouseEnter={() => prefetchTajweedTopic(topic.id)}
                        onFocus={() => prefetchTajweedTopic(topic.id)}
                        onPointerDown={() => prefetchTajweedTopic(topic.id)}
                        onClick={() => {
                          onSelectTopic(topic.id);
                          setTopicDropdownOpen(false);
                          playTabSwitch();
                        }}
                      >
                        <span className="header-sections-item-main reading-unit-item-main">
                          <span className="tajweed-topic-num-badge" aria-hidden="true">
                            {toArabicDigits(index + 1)}
                          </span>
                          <span className="header-sections-item-title">
                            {topic.title}
                          </span>
                        </span>
                        {isSelected && (
                          <Check
                            className="header-sections-item-check"
                            aria-label="الدرس الحالي"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
