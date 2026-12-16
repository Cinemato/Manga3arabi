import Navbar from '../components/landing/Navbar.jsx';
import Hero from '../components/landing/Hero.jsx';
import HowItWorks from '../components/landing/HowItWorks.jsx';
import Features from '../components/landing/Features.jsx';
import CtaSection from '../components/landing/CtaSection.jsx';
import Footer from '../components/landing/Footer.jsx';
import Shell from '../components/Shell.jsx';

export default function Landing() {
  return (
    <Shell header={<Navbar />}>
      <main>
        <Hero />
        <HowItWorks />
        <Features />
        <CtaSection />
      </main>
      <Footer />
    </Shell>
  );
}
