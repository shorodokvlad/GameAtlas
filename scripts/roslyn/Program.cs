// SPDX-License-Identifier: AGPL-3.0-only
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

if (args.Length != 1) throw new ArgumentException("Supply a Unity project root.");
var root = Path.GetFullPath(args[0]);
var folder = new DirectoryInfo(Path.Combine(root, "Assets"));
if (!folder.Exists || folder.LinkTarget != null) throw new ArgumentException("Missing local Assets directory.");
var hashes = new SortedDictionary<string,string>();
var trees = new List<SyntaxTree>();
var facts = new List<object>();
var skipped = 0;
var bytes = 0L;
var options = new EnumerationOptions {
    RecurseSubdirectories = true, AttributesToSkip = FileAttributes.ReparsePoint | FileAttributes.Hidden,
    IgnoreInaccessible = false
};
foreach (var file in folder.EnumerateFiles("*.cs", options))
{
    if (file.Length > 2097152) { skipped++; continue; }
    bytes += file.Length;
    if (bytes > 128 * 1024 * 1024) throw new InvalidOperationException("Script collection exceeds 128 MiB.");
    var path = Path.GetRelativePath(root,file.FullName).Replace(Path.DirectorySeparatorChar,'/');
    var data = File.ReadAllBytes(file.FullName);
    hashes[path] = Convert.ToHexStringLower(SHA256.HashData(data));
    using var stream = new MemoryStream(data);
    using var reader = new StreamReader(stream);
    trees.Add(CSharpSyntaxTree.ParseText(reader.ReadToEnd(),path:path));
}
// Bind source against the runtime only. Never build the game's projects or load its assemblies.
var runtime = Path.GetDirectoryName(typeof(object).Assembly.Location)!;
var references = new[]{"System.Private.CoreLib","System.Runtime","System.Collections","System.Linq"}
    .Select(name => MetadataReference.CreateFromFile(Path.Combine(runtime,name+".dll")));
var compilation = CSharpCompilation.Create("Inspection",trees,references,
    new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));
foreach (var tree in trees)
{
    var model = compilation.GetSemanticModel(tree);
    foreach (var node in tree.GetRoot().DescendantNodes())
    {
        void Record(string kind,ISymbol symbol,double? amount=null)
        {
            var line = node.GetLocation().GetLineSpan().StartLinePosition.Line + 1;
            var method = model.GetEnclosingSymbol(node.SpanStart) as IMethodSymbol;
            facts.Add(new { path=tree.FilePath,line,kind,name=symbol.Name,owner=symbol.ContainingType?.ToDisplayString()??"",
                method=method?.Name??"",amount });
        }
        if (node is MethodDeclarationSyntax declaration && model.GetDeclaredSymbol(declaration) is IMethodSymbol m)
            Record("method",m);
        if (node is VariableDeclaratorSyntax variable && variable.Initializer != null &&
            model.GetDeclaredSymbol(variable) is IFieldSymbol field &&
            Number(model.GetConstantValue(variable.Initializer.Value)) is double initial)
            Record("value",field,initial);
        if (node is AssignmentExpressionSyntax change && (change.IsKind(SyntaxKind.AddAssignmentExpression)
            || change.IsKind(SyntaxKind.SubtractAssignmentExpression)) &&
            model.GetSymbolInfo(change.Left).Symbol is IFieldSymbol or IPropertySymbol)
        {
            var symbol = model.GetSymbolInfo(change.Left).Symbol!;
            var amount = Number(model.GetConstantValue(change.Right));
            Record(change.IsKind(SyntaxKind.AddAssignmentExpression)?"add":"subtract",symbol,amount);
        }
    }
}
static double? Number(Optional<object?> value)
{
    if (!value.HasValue || value.Value is not (int or float or double or decimal or long or short or byte or uint or ulong or ushort or sbyte)) return null;
    var n=Convert.ToDouble(value.Value);
    return double.IsFinite(n)?n:null;
}
var output=Path.GetFullPath($"gameplay-{DateTime.UtcNow:yyyyMMdd-HHmmssfff}.gameatlas.json");
using var dest=new FileStream(output,FileMode.CreateNew);
JsonSerializer.Serialize(dest,new {format="gameatlas-roslyn-1",hashes,facts,skipped});
Console.WriteLine($"Analyzed {trees.Count} files. Import in Gameplay analysis: {output}");
