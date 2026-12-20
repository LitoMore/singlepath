import {useEffect, useState} from 'react';

export function useNotice() {
	const [notice, notify] = useState('');
	useEffect(() => {
		if (!notice) {
			return;
		}

		const timer = setTimeout(() => {
			notify('');
		}, 2200);
		return () => {
			clearTimeout(timer);
		};
	}, [notice]);
	return [notice, notify] as const;
}
