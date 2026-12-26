import type { Metadata } from 'next';
import { Plain } from '../plain';

export const metadata: Metadata = { title: 'Connect', description: 'Plug an AI tool into MATTER. It can look through the parts and fetch any of them.' };

export default function Connect() {
  return (
    <Plain title="Your AI tool can fetch any part." line="Give it one address: the address of this site with /mcp at the end. It speaks the Model Context Protocol over HTTP.">
      <p>Then say what you need: a menu that feels heavy, a finished website, or two of them made into one.</p>
    </Plain>
  );
}
