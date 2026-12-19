// @ts-check
import Head from 'next/head';
import { SITE_ORIGIN } from 'src/lib/routes';
import NanuPikaAdventures from 'src/components/nanu-pika-td.jsx';

export default function NanuPikaTDPage() {
  return (
    <>
      <Head>
        <title>Tower Defense: Nanu Pika | Brooks Roley</title>
        <meta name="description" content="Tower defense with cat wizards. Place towers, survive ant waves, level up." />
        <meta property="og:title" content="Tower Defense: Nanu Pika | Brooks Roley" key="og:title" />
        <meta property="og:description" content="Tower defense with cat wizards. Place towers, survive ant waves, level up." key="og:description" />
        <meta property="og:image" content={`${SITE_ORIGIN}/lion.jpg`} key="og:image" />
      </Head>
      <NanuPikaAdventures />
    </>
  );
}
