import {Check, Share2} from 'lucide-react';
import {useNotice} from './use-notice.ts';

export async function copyLink(url: URL, notify: (message: string) => void) {
	try {
		await navigator.clipboard.writeText(url.href);
		notify('Link copied');
	} catch {
		// eslint-disable-next-line no-alert -- Offer manual copying when clipboard access is denied.
		globalThis.prompt('Copy link', url.href);
	}
}

export function CopyGuideLink({hash}: {hash: string}) {
	const [notice, notify] = useNotice();
	const label = notice || 'Share';
	return (
		<button
			className='plain copyLink'
			aria-label={label}
			aria-live='polite'
			title={notice || 'Copy a link to share this guide'}
			onClick={() => {
				const url = new URL(location.href);
				url.search = '';
				url.hash = hash;
				void copyLink(url, notify);
			}}
		>
			{notice ? <Check size={16} /> : <Share2 size={16} />}
			<span>{label}</span>
		</button>
	);
}
