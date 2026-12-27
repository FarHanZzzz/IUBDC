"use client";

import { SpotlightCard } from "./ReactBits";

export default function HomeFaq() {
  return (
    <section className="seoFaq wrap" aria-label="About IUB Debate Club" id="faq">
      <div className="sectionHead homeSecHead">
        <div>
          <span className="homeSecKicker">About IUBDC</span>
          <h2>Questions about IUB Debate Club</h2>
        </div>
      </div>
      <div className="seoFaqGrid">
        <SpotlightCard as="article" theme="light" className="seoFaqCard">
          <h3>What is IUBDC?</h3>
          <p>IUBDC is the Debate Club of Independent University, Bangladesh. Its platform supports live parliamentary debate, motion research, club tournaments and official adjudication.</p>
        </SpotlightCard>
        <SpotlightCard as="article" theme="light" className="seoFaqCard">
          <h3>What debate formats does IUBDC use?</h3>
          <p>Asian Parliamentary and British Parliamentary debate, with structured speaker timers, private team preparation rooms, points of information tracking and judge scorecards.</p>
        </SpotlightCard>
        <SpotlightCard as="article" theme="light" className="seoFaqCard">
          <h3>How many motions are in the library?</h3>
          <p>More than 46,000 real tournament motions. Debaters can search the archive and build grounded Government and Opposition research briefs.</p>
        </SpotlightCard>
        <SpotlightCard as="article" theme="light" className="seoFaqCard">
          <h3>What is IUBDC’s biggest international achievement?</h3>
          <p>IUBDC won the Asian Open Championship at UADC in Bandung in 2018, the first institution from Bangladesh to win that title, and reached the WUDC ESL Quarterfinals in 2024.</p>
        </SpotlightCard>
      </div>
    </section>
  );
}
