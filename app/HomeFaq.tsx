"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Plus } from "lucide-react";
import { EASE_EDITORIAL, HairlineDraw } from "./MotionPrimitives";

interface FaqItem {
  num: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    num: "01",
    question: "What is IUBDC, and what spirit gathers us in the chamber?",
    answer:
      "IUBDC is the debating society of Independent University, Bangladesh—a house where curiosity is taken seriously and every conviction must earn its keep. Like an orchestra tuning before a symphony begins, we come together not to drown one another out, but to listen closely, question honestly, and discover what holds true when tested against an equal mind.",
  },
  {
    num: "02",
    question: "Which parliamentary formats do we practise and adjudicate?",
    answer:
      "Our floors run both Asian Parliamentary (three speakers a side with reply speeches) and British Parliamentary (four benches of two speakers, eight voices in dialogue). Each chamber honours real tournament rhythm: isolated private preparation rooms, protected first and last minutes marked by the bell, live Points of Information, and written adjudication from a human Judge.",
  },
  {
    num: "03",
    question: "How vast is the motion library, and who may study it?",
    answer:
      "The archive holds 46,573 real tournament motions spanning politics, international relations, law, economics, philosophy, and human rights. It remains open to every student and curious reader—whether you are preparing for your very first novice round or tracing the historical roots of a grand final motion.",
  },
  {
    num: "04",
    question: "What marks IUBDC’s legacy on the international circuit?",
    answer:
      "In 2018, in Bandung, Indonesia, IUBDC became the first university from Bangladesh to claim the Open Championship of the United Asian Debate Championship—a quiet proof that disciplined reasoning travels across every border. In 2024, our speakers carried that standard to the ESL Quarterfinals of the World University Debate Championship against more than three hundred teams worldwide.",
  },
  {
    num: "05",
    question: "Do I need prior tournament experience to take the floor?",
    answer:
      "Not at all. Socrates began with wonder, not certainty. Every seasoned champion in our club once stood at a lectern for the first time with trembling notes and an untested thought. Sign in, explore the archive, find a sparring partner whose hours match yours, and learn the craft one honest speech at a time.",
  },
];

export default function HomeFaq() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const reduce = useReducedMotion();

  return (
    <section
      className="seoFaq wrap"
      aria-label="Questions about IUB Debate Club"
      id="faq"
    >
      <div className="faqHeaderSplit">
        <div>
          <span className="qclayMonoBadge light">DIALOGUE &amp; INQUIRY ↳</span>
          <h2 className="faqBigHeading">
            Questions asked before <em>taking the floor.</em>
          </h2>
        </div>
        <p className="faqHeaderLead">
          Select any question below to read how our chambers work, what we
          believe about honest argument, and how you can begin.
        </p>
      </div>

      <div className="faqAccordion" role="list">
        <HairlineDraw tone="light" />
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div
              key={item.num}
              className={`faqRow ${isOpen ? "isOpen" : ""}`}
              role="listitem"
            >
              <button
                type="button"
                className="faqTrigger"
                aria-expanded={isOpen}
                aria-controls={`faq-panel-${item.num}`}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                data-cursor={isOpen ? "Close" : "Read"}
              >
                <span className="faqAccentBar" aria-hidden="true" />
                <span className="faqNum">{item.num}</span>
                <span className="faqQuestionText">{item.question}</span>
                <span className="faqToggleIcon" aria-hidden="true">
                  <Plus size={20} strokeWidth={2} />
                </span>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    id={`faq-panel-${item.num}`}
                    className="faqPanel"
                    initial={
                      reduce ? false : { height: 0, opacity: 0, y: -6 }
                    }
                    animate={{ height: "auto", opacity: 1, y: 0 }}
                    exit={
                      reduce ? undefined : { height: 0, opacity: 0, y: -4 }
                    }
                    transition={{ duration: 0.42, ease: EASE_EDITORIAL }}
                  >
                    <div className="faqPanelInner">
                      <p>{item.answer}</p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <HairlineDraw tone="light" />
            </div>
          );
        })}
      </div>
    </section>
  );
}
