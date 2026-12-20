import {useLayoutEffect, useRef, type ReactNode} from 'react';
import {X} from 'lucide-react';

export function Modal({
	title,
	action,
	onClose,
	children,
	className = '',
}: {
	title: string;
	action?: ReactNode;
	onClose: () => void;
	children: ReactNode;
	className?: string;
}) {
	const ref = useRef<HTMLDialogElement>(null);
	useLayoutEffect(() => {
		const d = ref.current!;
		d.showModal();
		d.querySelector<HTMLInputElement>('input[type=search]')?.focus();
		return () => {
			d.close();
		};
	}, []);
	return (
		<dialog
			aria-label={title}
			ref={ref}
			className={className}
			onCancel={onClose}
			onClick={event => {
				if (event.target === ref.current) {
					onClose();
				}
			}}
		>
			<div className='dialogBody'>
				<div className='row'>
					<h2>{title}</h2>
					<div className='group'>
						{action}
						<button className='plain square' aria-label='Close' onClick={onClose}>
							<X />
						</button>
					</div>
				</div>
				{children}
			</div>
		</dialog>
	);
}
