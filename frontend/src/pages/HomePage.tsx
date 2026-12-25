import { ActivitiesSection } from '../landing/components/ActivitiesSection';
import { EcosystemSection } from '../landing/components/EcosystemSection';
import { FinalCTASection } from '../landing/components/FinalCTASection';
import { Footer } from '../landing/components/Footer';
import { HeroSection } from '../landing/components/HeroSection';
import { LearningGrowthSection } from '../landing/components/LearningGrowthSection';
import { Navbar } from '../landing/components/Navbar';
import { PlatformIntroSection } from '../landing/components/PlatformIntroSection';
import { SchoolEcosystemSection } from '../landing/components/SchoolEcosystemSection';
import { SpecialExperiencesSection } from '../landing/components/SpecialExperiencesSection';
import { StudentExperienceSection } from '../landing/components/StudentExperienceSection';
import { TalentPassportSection } from '../landing/components/TalentPassportSection';
import { WhySkiilskuulSection } from '../landing/components/WhySkiilskuulSection';
import type { LandingRegisterRole } from '../landing/data';
import { useScrollReveal } from '../landing/hooks/useScrollReveal';
import '../landing/theme.css';

interface HomePageProps {
  onNavigateSignIn: () => void;
  onNavigateRegister?: (role: LandingRegisterRole) => void;
}

export function HomePage({ onNavigateSignIn, onNavigateRegister }: HomePageProps) {
  useScrollReveal();

  const handleRegister = (role: LandingRegisterRole) => {
    if (onNavigateRegister) {
      onNavigateRegister(role);
    } else {
      onNavigateSignIn();
    }
  };

  return (
    <div className="skl-landing">
      <Navbar onNavigateSignIn={onNavigateSignIn} onNavigateRegister={handleRegister} />

      <main>
        <HeroSection onNavigateRegister={handleRegister} />
        <PlatformIntroSection />
        <EcosystemSection
          onNavigateRegister={handleRegister}
          onNavigateSignIn={onNavigateSignIn}
        />
        <StudentExperienceSection />
        <LearningGrowthSection />
        <TalentPassportSection />
        <ActivitiesSection />
        <SpecialExperiencesSection onNavigateRegister={handleRegister} />
        <SchoolEcosystemSection />
        <WhySkiilskuulSection />
        <FinalCTASection onNavigateRegister={handleRegister} />
      </main>

      <Footer onNavigateSignIn={onNavigateSignIn} onNavigateRegister={handleRegister} />
    </div>
  );
}
