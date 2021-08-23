use chrono::*;

fn main() {
    let now = chrono::Local::now();
    let name = match now.weekday() {
      chrono::Weekday::Mon => "Fuckface", // I hate Mondays
      _ => "World",                                                                                                         }; 
    println!("Hello, {}!", name);
}
