export function getGreeting(whom:string) : Promise<string> {
	return Promise.resolve(`Hello, ${whom}!`);
}

export function greet(whom:string) : Promise<void> {
	return getGreeting(whom).then(greeting => alert(greeting));
}
