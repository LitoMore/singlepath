function tokenClass(token: string) {
	if (token.startsWith('<') || token.endsWith('>')) {
		return 'tag';
	}

	if (token.endsWith('=')) {
		return 'attr';
	}

	return token.startsWith('"') ? 'value' : '';
}

export function CodeBlock({text, label}: {text: string; label?: string}) {
	return (
		<pre tabIndex={0} aria-label={label}>
			<code>
				{text
					.split(/(<\/?[\w-]+|(?<![\w\-:])[\w\-:]+=|"[^"]*"|\/?>)/u)
					.map((s, i) => (
						<span
							key={i}
							className={tokenClass(s)}
						>
							{s}
						</span>
					))}
			</code>
		</pre>
	);
}
